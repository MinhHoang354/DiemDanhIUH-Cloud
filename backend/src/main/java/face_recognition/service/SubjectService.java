package face_recognition.service;

import face_recognition.dto.request.SubjectProfileRequest;
import face_recognition.dto.request.SubjectRequest;
import face_recognition.dto.response.PagedResponse;
import face_recognition.dto.response.StudentClassResponse;
import face_recognition.dto.response.SubjectResponse;
import face_recognition.model.ClassEnrollment;
import face_recognition.model.EnrollmentStatus;
import face_recognition.model.RecognitionLog;
import face_recognition.model.Subject;
import face_recognition.model.User;
import face_recognition.repository.ClassEnrollmentRepository;
import face_recognition.repository.RecognitionLogRepository;
import face_recognition.repository.SubjectRepository;
import face_recognition.repository.UserRepository;
import face_recognition.specification.SubjectSpecification;
import face_recognition.validation.UsernamePolicy;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SubjectService {

    private final SubjectRepository subjectRepository;
    private final UserRepository userRepository;
    private final RecognitionLogRepository logRepository;
    private final ClassEnrollmentRepository enrollmentRepository;
    private final UsernamePolicy usernamePolicy;
    private final TeacherScopeService scopeService;

    private static final String AVATAR_DIR = "./avatars_db/";
    private static final Set<String> ALLOWED_AVATAR_TYPES =
            Set.of("image/jpeg", "image/png", "image/webp");

    public String getMyAvatarUrl(String username) {
        return subjectRepository.findByLinkedUser_Username(username)
                .map(Subject::getAvatarPath)
                .map(path -> "/uploads/avatars/" + path)
                .orElse(null);
    }

    public SubjectResponse uploadAvatar(Long id, MultipartFile file) throws IOException {
        Subject subject = findById(id);

        if (file == null || file.isEmpty())
            throw new RuntimeException("Vui lòng chọn ảnh!");
        if (file.getContentType() == null || !ALLOWED_AVATAR_TYPES.contains(file.getContentType()))
            throw new RuntimeException("Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP!");
        if (file.getSize() > 5 * 1024 * 1024)
            throw new RuntimeException("Ảnh không được vượt quá 5MB!");

        Path dir = Paths.get(AVATAR_DIR);
        Files.createDirectories(dir);

        deletePhysicalAvatar(subject.getAvatarPath());

        String ext = extractExtension(file.getOriginalFilename());
        String filename = "subject_" + id + "_" + UUID.randomUUID() + ext;
        Path target = dir.resolve(filename);
        file.transferTo(target);

        subject.setAvatarPath(filename);
        subjectRepository.save(subject);

        return toDTO(subject, scopeService.scopedOwnerIdOrNull());
    }

    public void deleteAvatar(Long id) {
        Subject subject = findById(id);
        deletePhysicalAvatar(subject.getAvatarPath());
        subject.setAvatarPath(null);
        subjectRepository.save(subject);
    }

    private void deletePhysicalAvatar(String avatarFilename) {
        if (avatarFilename == null || avatarFilename.isBlank()) return;
        try {
            Files.deleteIfExists(Paths.get(AVATAR_DIR).resolve(avatarFilename));
        } catch (IOException ignored) {
        }
    }

    private String extractExtension(String originalFilename) {
        if (originalFilename == null || !originalFilename.contains("."))
            return "";
        return originalFilename.substring(originalFilename.lastIndexOf('.'));
    }

    public void resetTrained(Long subjectId) {
        Subject subject = findById(subjectId);
        subject.setIsTrained(false);
        subjectRepository.save(subject);
    }

    public Subject findByUsername(String username) {
        return subjectRepository.findByLinkedUser_Username(username)
                .orElse(null);
    }

    public void markTrained(Long subjectId) {
        Subject subject = findById(subjectId);
        subject.setIsTrained(true);
        subjectRepository.save(subject);
    }

    @Transactional
    public int ensureFaceLabel(Long subjectId) {
        Subject subject = findById(subjectId);
        if (subject.getFaceLabel() != null) {
            return subject.getFaceLabel();
        }
        Integer maxLabel = subjectRepository.findMaxFaceLabelIncludingDeleted();
        int nextLabel = (maxLabel == null) ? 1 : maxLabel + 1;
        subject.setFaceLabel(nextLabel);
        subject.setFaceImagesPath("./faces_db/subject_" + nextLabel + "/");
        subjectRepository.save(subject);
        return nextLabel;
    }

    public List<Subject> findAll() {
        return subjectRepository.findAll();
    }

    public List<Subject> findAllScoped(Long ownerUserId) {
        if (ownerUserId == null) {
            return subjectRepository.findAll();
        }
        return subjectRepository.findAllScopedByOwnerId(ownerUserId);
    }

    public PagedResponse<SubjectResponse> getAll(String search, Long classId, int page, int size) {
        return getAll(search, classId, null, page, size);
    }

    public PagedResponse<SubjectResponse> getAll(String search, Long classId, Boolean trained, int page, int size) {
        Long ownerId = scopeService.scopedOwnerIdOrNull();
        PageRequest pageable = PageRequest.of(page, size, Sort.by("createdAt").descending());
        Specification<Subject> spec = SubjectSpecification.filter(search, classId, trained, ownerId);
        Page<Subject> result = subjectRepository.findAll(spec, pageable);
        return PagedResponse.of(result, entity -> toDTO(entity, ownerId));
    }

    public SubjectResponse getById(Long id) {
        Subject subject = findById(id);
        scopeService.requireManageableSubject(subject);
        return toDTO(subject, scopeService.scopedOwnerIdOrNull());
    }

    public Subject findById(Long id) {
        return subjectRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sinh viên id: " + id));
    }

    public Subject getByFaceLabel(Integer label) {
        return subjectRepository.findByFaceLabel(label)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy face label: " + label));
    }

    public java.util.Optional<Subject> findByFaceLabel(Integer label) {
        return subjectRepository.findByFaceLabel(label);
    }

    public List<Integer> getAllFaceLabels() {
        return subjectRepository.findAllFaceLabels();
    }

    public SubjectResponse create(SubjectRequest request) {
        validate(request, null);
        Subject entity = toEntity(request);
        User currentUser = scopeService.currentUserOrNull(null);
        if (currentUser != null && scopeService.isLecturer(currentUser)) {
            entity.setCreatedBy(currentUser);
        }
        Integer maxLabel = subjectRepository.findMaxFaceLabelIncludingDeleted();
        int nextLabel = (maxLabel == null) ? 1 : maxLabel + 1;
        entity.setFaceLabel(nextLabel);
        entity.setFaceImagesPath("./faces_db/subject_" + nextLabel + "/");
        entity.setIsTrained(false);
        return toDTO(subjectRepository.save(entity), scopeService.scopedOwnerIdOrNull());
    }

    @Transactional
    public SubjectResponse update(Long id, SubjectRequest request) {
        Subject existing = findById(id);
        scopeService.requireManageableSubject(existing);
        validate(request, id);
        updateEntity(existing, request);
        Subject saved = subjectRepository.save(existing);
        User linked = saved.getLinkedUser();
        if (linked != null) {
            if (request.getLinkedUsername() != null && !request.getLinkedUsername().isBlank()) {
                String nextUsername = usernamePolicy.normalizeAndValidate(request.getLinkedUsername());
                if (!nextUsername.equals(linked.getUsername()) && userRepository.existsByUsernameIgnoreCase(nextUsername))
                    throw new RuntimeException("Tên đăng nhập đã tồn tại!");
                linked.setUsername(nextUsername);
            }
            linked.setFullName(saved.getFullName());
            linked.setEmail(saved.getEmail());
            userRepository.save(linked);
        }
        return toDTO(saved, scopeService.scopedOwnerIdOrNull());
    }

    public SubjectResponse updateOwnProfile(String username, SubjectProfileRequest request) {
        throw new RuntimeException("Sinh viên không được tự chỉnh sửa thông tin hồ sơ. Vui lòng liên hệ quản trị viên.");
    }

    @Transactional
    public void delete(Long id) {
        deleteAfterFaceRemoval(id);
    }

    @Transactional
    public void deleteAfterFaceRemoval(Long id) {
        Subject subject = findById(id);
        enrollmentRepository.markActiveAsLeftForSubject(
                id, EnrollmentStatus.ACTIVE, EnrollmentStatus.LEFT, LocalDateTime.now());
        deletePhysicalAvatar(subject.getAvatarPath());
        subject.setAvatarPath(null);
        subject.setIsTrained(false);
        subject.setIsDeleted(true);
        subject.setFaceLabel(null);
        if (subject.getStudentCode() != null && !subject.getStudentCode().contains("_del_")) {
            subject.setStudentCode(subject.getStudentCode() + "_del_" + subject.getId());
        }
        subjectRepository.save(subject);

        User linkedUser = subject.getLinkedUser();
        if (linkedUser != null) {
            releaseDeletedUserUniqueFields(linkedUser);
            userRepository.save(linkedUser);
        }
    }

    public void releaseDeletedUserUniqueFields(User user) {
        user.setIsDeleted(true);
        user.setIsLocked(true);
        user.setEmail(null);
        user.setSessionVersion((user.getSessionVersion() == null ? 0L : user.getSessionVersion()) + 1L);
        String suffix = "_del_" + user.getId();
        String base = user.getUsername() == null ? "user" : user.getUsername();
        if (!base.contains("_del_")) {
            int maxBase = Math.max(1, 50 - suffix.length());
            user.setUsername((base.length() > maxBase ? base.substring(0, maxBase) : base) + suffix);
        }
    }

    public void markAllTrained() {
        List<Subject> all = subjectRepository.findAll();
        all.forEach(s -> s.setIsTrained(true));
        subjectRepository.saveAll(all);
    }

    public void logRecognition(Long subjectId, Double confidence) {
        Subject subject = findById(subjectId);
        RecognitionLog log = RecognitionLog.builder()
                .subject(subject)
                .confidence(confidence)
                .build();
        logRepository.save(log);
    }

    public SubjectResponse toDTO(Subject entity) {
        return toDTO(entity, null);
    }

    public SubjectResponse toDTO(Subject entity, Long ownerUserId) {
        List<ClassEnrollment> enrollments = enrollmentRepository.findBySubject_IdAndStatus(
                entity.getId(), EnrollmentStatus.ACTIVE);
        if (ownerUserId != null) {
            enrollments = enrollments.stream()
                    .filter(e -> e.getClassRoom() != null
                            && e.getClassRoom().getOwner() != null
                            && Objects.equals(e.getClassRoom().getOwner().getId(), ownerUserId))
                    .toList();
        }
        return SubjectResponse.builder()
                .id(entity.getId())
                .fullName(entity.getFullName())
                .studentCode(entity.getStudentCode())
                .dateOfBirth(entity.getDateOfBirth())
                .phone(entity.getPhone())
                .email(entity.getEmail())
                .address(entity.getAddress())
                .notes(entity.getNotes())
                .faceLabel(entity.getFaceLabel())
                .isTrained(entity.getIsTrained())
                .createdAt(entity.getCreatedAt())
                .updatedAt(entity.getUpdatedAt())
                .classRoomId(null)
                .classRoomName(null)
                .classRoomCode(null)
                .activeClasses(enrollments.stream()
                        .map(e -> StudentClassResponse.builder()
                                .enrollmentId(e.getId())
                                .classId(e.getClassRoom().getId())
                                .classCode(e.getClassRoom().getCode())
                                .className(e.getClassRoom().getName())
                                .teacher(e.getClassRoom().getTeacher())
                                .status(e.getStatus().name())
                                .joinedAt(e.getJoinedAt()).build()).toList())
                .linkedUserId(entity.getLinkedUser() != null ? entity.getLinkedUser().getId() : null)
                .linkedUsername(entity.getLinkedUser() != null ? entity.getLinkedUser().getUsername() : null)
                .avatarUrl(entity.getAvatarPath() != null
                        ? "/uploads/avatars/" + entity.getAvatarPath()
                        : null)
                .build();
    }

    private Subject toEntity(SubjectRequest request) {
        Subject subject = new Subject();
        subject.setFullName(request.getFullName().trim());
        subject.setStudentCode(request.getStudentCode().trim());
        subject.setDateOfBirth(request.getDateOfBirth());
        subject.setPhone(blankToNull(request.getPhone()));
        subject.setEmail(blankToNull(request.getEmail()));
        subject.setAddress(blankToNull(request.getAddress()));
        subject.setNotes(blankToNull(request.getNotes()));
        if (request.getLinkedUserId() != null) userRepository.findById(request.getLinkedUserId()).ifPresent(subject::setLinkedUser);
        return subject;
    }

    private void updateEntity(Subject entity, SubjectRequest request) {
        entity.setFullName(request.getFullName().trim());
        entity.setStudentCode(request.getStudentCode().trim());
        entity.setDateOfBirth(request.getDateOfBirth());
        entity.setPhone(blankToNull(request.getPhone()));
        entity.setEmail(blankToNull(request.getEmail()));
        entity.setAddress(blankToNull(request.getAddress()));
        entity.setNotes(blankToNull(request.getNotes()));
    }

    private void validate(SubjectRequest r, Long excludeId) {
        if (r.getFullName() == null || r.getFullName().isBlank()) throw new RuntimeException("Họ tên không được để trống!");
        if (!r.getFullName().trim().matches("^[\\p{L}]+(?: +[\\p{L}]+)*$")) throw new RuntimeException("Họ và tên chỉ được chứa chữ và khoảng trắng.");
        if (r.getStudentCode() == null || !r.getStudentCode().trim().matches("^\\d{8}$")) throw new RuntimeException("Mã sinh viên phải gồm đúng 8 chữ số!");
        String code = r.getStudentCode().trim();
        boolean duplicateCode = excludeId == null
                ? subjectRepository.existsByStudentCode(code)
                : subjectRepository.existsByStudentCodeAndIdNot(code, excludeId);
        if (duplicateCode) throw new RuntimeException("Mã số sinh viên này đã tồn tại trong hệ thống!");
        if (r.getPhone() != null && !r.getPhone().isBlank() && !r.getPhone().matches("^[0-9]+$")) throw new RuntimeException("SĐT không hợp lệ!");
        if (r.getEmail() != null && !r.getEmail().isBlank() && !r.getEmail().matches("^[A-Za-z0-9+_.-]+@(.+)$")) throw new RuntimeException("Email không hợp lệ!");
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
