package face_recognition.service;

import face_recognition.dto.request.JoinClassRequest;
import face_recognition.dto.response.*;
import face_recognition.model.*;
import face_recognition.repository.*;
import face_recognition.specification.ClassRoomSpecification;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ClassEnrollmentService {
    private final ClassEnrollmentRepository enrollmentRepository;
    private final ClassRoomRepository classRoomRepository;
    private final SubjectRepository subjectRepository;
    private final TeacherScopeService scopeService;

    public List<StudentClassResponse> getMyActiveClasses(String username) {
        Subject subject = currentSubject(username);
        return enrollmentRepository.findBySubject_IdAndStatus(subject.getId(), EnrollmentStatus.ACTIVE)
                .stream().map(this::toStudentClass).collect(Collectors.toList());
    }

    public PagedResponse<AvailableClassResponse> getAvailableClasses(String search, int page, int size) {
        PageRequest pageable = PageRequest.of(page, size, Sort.by("createdAt").descending());
        Specification<ClassRoom> spec = ClassRoomSpecification.filter(search);
        Page<ClassRoom> rooms = classRoomRepository.findAll(spec, pageable);
        List<AvailableClassResponse> filtered = rooms.getContent().stream().map(this::toAvailable).toList();
        return PagedResponse.<AvailableClassResponse>builder()
                .content(filtered).currentPage(page).totalPages(rooms.getTotalPages())
                .totalElements(rooms.getTotalElements()).pageSize(size)
                .isFirst(page == 0).isLast(page + 1 >= rooms.getTotalPages())
                .hasNext(page + 1 < rooms.getTotalPages()).hasPrevious(page > 0).build();
    }

    @Transactional
    public StudentClassResponse join(String username, JoinClassRequest request) {
        Subject subject = currentSubject(username);
        ClassRoom room = resolveAndLock(request);
        if (Boolean.TRUE.equals(room.getIsDeleted())) throw new RuntimeException("Lớp học hiện không khả dụng.");
        if (request.getJoinCode() == null || room.getJoinCode() == null ||
                !room.getJoinCode().equalsIgnoreCase(request.getJoinCode().trim()))
            throw new RuntimeException("Mã tham gia lớp không chính xác.");
        if (enrollmentRepository.existsBySubject_IdAndClassRoom_IdAndStatus(subject.getId(), room.getId(), EnrollmentStatus.ACTIVE))
            throw new RuntimeException("Bạn đã tham gia lớp này.");
        long current = enrollmentRepository.countByClassRoom_IdAndStatus(room.getId(), EnrollmentStatus.ACTIVE);
        if (room.getMaxStudents() != null && current >= room.getMaxStudents())
            throw new RuntimeException("Lớp học đã đủ sĩ số.");
        ClassEnrollment enrollment = enrollmentRepository.save(ClassEnrollment.builder()
                .subject(subject).classRoom(room).status(EnrollmentStatus.ACTIVE)
                .joinedAt(LocalDateTime.now()).build());
        return toStudentClass(enrollment);
    }

    @Transactional
    public void leave(String username, Long classId) {
        Subject subject = currentSubject(username);
        ClassEnrollment enrollment = enrollmentRepository
                .findFirstBySubject_IdAndClassRoom_IdAndStatus(subject.getId(), classId, EnrollmentStatus.ACTIVE)
                .orElseThrow(() -> new RuntimeException("Bạn chưa tham gia lớp này."));
        enrollment.setStatus(EnrollmentStatus.LEFT);
        enrollment.setLeftAt(LocalDateTime.now());
        enrollmentRepository.save(enrollment);
    }

    public boolean isActiveMember(Long subjectId, Long classId) {
        return enrollmentRepository.existsBySubject_IdAndClassRoom_IdAndStatus(subjectId, classId, EnrollmentStatus.ACTIVE);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ClassMemberResponse> getAdminMembers(Long classId, String q, int page, int size) {
        ClassRoom room = classRoomRepository.findById(classId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp học."));
        scopeService.requireOwnedClass(room);
        String search = q == null ? "" : q.trim();
        Page<ClassEnrollment> members = search.isEmpty()
                ? enrollmentRepository.findActiveMembersByClassId(
                        room.getId(), EnrollmentStatus.ACTIVE, PageRequest.of(page, size, Sort.by("joinedAt").descending()))
                : enrollmentRepository.searchActiveMembersByClassId(
                        room.getId(), EnrollmentStatus.ACTIVE, search, PageRequest.of(page, size, Sort.by("joinedAt").descending()));
        return PagedResponse.of(members, this::toClassMember);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ClassMemberResponse> getAdminMembers(Long classId, int page, int size) {
        return getAdminMembers(classId, "", page, size);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ClassMemberCandidateResponse> searchAdminCandidates(Long classId, String q, int page, int size) {
        ClassRoom room = classRoomRepository.findById(classId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp học."));
        scopeService.requireOwnedClass(room);
        String search = q == null ? "" : q.trim();
        Long ownerId = scopeService.scopedOwnerIdOrNull();
        // Lecturers must enter MSSV, name, or username to look up students outside their classes.
        if (ownerId != null && search.isEmpty()) {
            return PagedResponse.<ClassMemberCandidateResponse>builder()
                    .content(List.of())
                    .currentPage(page)
                    .totalPages(0)
                    .totalElements(0)
                    .pageSize(size)
                    .isFirst(true)
                    .isLast(true)
                    .hasNext(false)
                    .hasPrevious(false)
                    .build();
        }
        Page<Subject> candidates = subjectRepository.searchAdminClassCandidates(
                search, User.Role.USER, PageRequest.of(page, size, Sort.by("fullName").ascending()));
        Set<Long> activeIds = new HashSet<>(enrollmentRepository.findActiveSubjectIdsByClassId(room.getId(), EnrollmentStatus.ACTIVE));
        return PagedResponse.of(candidates, subject -> ClassMemberCandidateResponse.builder()
                .subjectId(subject.getId())
                .studentCode(subject.getStudentCode())
                .fullName(subject.getFullName())
                .username(subject.getLinkedUser() != null ? subject.getLinkedUser().getUsername() : null)
                .activeInClass(activeIds.contains(subject.getId()))
                .build());
    }

    @Transactional
    public ClassMemberResponse adminAddStudent(Long classId, Long subjectId) {
        ClassRoom room = classRoomRepository.findByIdForUpdate(classId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp học."));
        scopeService.requireOwnedClass(room);
        Subject subject = subjectRepository.findById(subjectId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sinh viên."));
        if (subject.getLinkedUser() != null && subject.getLinkedUser().getRole() != User.Role.USER)
            throw new RuntimeException("Tài khoản này không phải tài khoản sinh viên.");
        if (enrollmentRepository.existsBySubject_IdAndClassRoom_IdAndStatus(subjectId, classId, EnrollmentStatus.ACTIVE))
            throw new RuntimeException("Sinh viên đã tham gia lớp này.");
        long current = enrollmentRepository.countByClassRoom_IdAndStatus(classId, EnrollmentStatus.ACTIVE);
        if (room.getMaxStudents() != null && current >= room.getMaxStudents())
            throw new RuntimeException("Lớp học đã đủ sĩ số.");
        ClassEnrollment enrollment = enrollmentRepository.save(ClassEnrollment.builder()
                .subject(subject)
                .classRoom(room)
                .status(EnrollmentStatus.ACTIVE)
                .joinedAt(LocalDateTime.now())
                .build());
        return toClassMember(enrollment);
    }

    @Transactional
    public Map<String, Object> adminAddStudentsBulk(Long classId, List<Long> subjectIds) {
        if (subjectIds == null || subjectIds.isEmpty()) {
            throw new RuntimeException("Vui lòng chọn ít nhất một sinh viên.");
        }
        ClassRoom room = classRoomRepository.findByIdForUpdate(classId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp học."));
        scopeService.requireOwnedClass(room);
        long current = enrollmentRepository.countByClassRoom_IdAndStatus(classId, EnrollmentStatus.ACTIVE);
        int maxStudents = room.getMaxStudents() != null ? room.getMaxStudents() : Integer.MAX_VALUE;
        int added = 0;
        int skipped = 0;
        List<Long> uniqueIds = subjectIds.stream().filter(Objects::nonNull).distinct().toList();
        for (Long subjectId : uniqueIds) {
            if (current >= maxStudents) {
                skipped++;
                continue;
            }
            Subject subject = subjectRepository.findById(subjectId).orElse(null);
            if (subject == null || (subject.getLinkedUser() != null && subject.getLinkedUser().getRole() != User.Role.USER)) {
                skipped++;
                continue;
            }
            if (enrollmentRepository.existsBySubject_IdAndClassRoom_IdAndStatus(subjectId, classId, EnrollmentStatus.ACTIVE)) {
                skipped++;
                continue;
            }
            enrollmentRepository.save(ClassEnrollment.builder()
                    .subject(subject)
                    .classRoom(room)
                    .status(EnrollmentStatus.ACTIVE)
                    .joinedAt(LocalDateTime.now())
                    .build());
            added++;
            current++;
        }
        return Map.of(
                "added", added,
                "skipped", skipped,
                "message", added > 0
                        ? "Đã thêm " + added + " sinh viên vào lớp." + (skipped > 0 ? " (Bỏ qua " + skipped + " SV đã có/vượt sĩ số)" : "")
                        : "Không có sinh viên mới nào được thêm."
        );
    }

    @Transactional
    public void adminKickStudent(Long classId, Long subjectId) {
        ClassRoom room = classRoomRepository.findById(classId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp học."));
        scopeService.requireOwnedClass(room);
        ClassEnrollment enrollment = enrollmentRepository
                .findFirstBySubject_IdAndClassRoom_IdAndStatus(subjectId, classId, EnrollmentStatus.ACTIVE)
                .orElseThrow(() -> new RuntimeException("Sinh viên không còn tham gia lớp này."));
        enrollment.setStatus(EnrollmentStatus.LEFT);
        enrollment.setLeftAt(LocalDateTime.now());
        enrollmentRepository.save(enrollment);
    }

    private Subject currentSubject(String username) {
        return subjectRepository.findByLinkedUser_Username(username)
                .orElseThrow(() -> new RuntimeException("Tài khoản chưa liên kết với sinh viên!"));
    }

    private ClassRoom resolveAndLock(JoinClassRequest request) {
        Long id = request.getClassId();
        if (id == null && request.getClassCode() != null && !request.getClassCode().isBlank()) {
            id = classRoomRepository.findByCodeIgnoreCase(request.getClassCode().trim())
                    .map(ClassRoom::getId)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp học."));
        }
        if (id == null && request.getJoinCode() != null && !request.getJoinCode().isBlank()) {
            id = classRoomRepository.findByJoinCodeIgnoreCase(request.getJoinCode().trim())
                    .map(ClassRoom::getId)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp học với mã tham gia này."));
        }
        if (id == null) throw new RuntimeException("Không tìm thấy lớp học.");
        return classRoomRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp học."));
    }

    private StudentClassResponse toStudentClass(ClassEnrollment e) {
        ClassRoom c = e.getClassRoom();
        return StudentClassResponse.builder()
                .enrollmentId(e.getId()).classId(c.getId()).classCode(c.getCode()).className(c.getName())
                .teacher(c.getTeacher()).status(e.getStatus().name()).joinedAt(e.getJoinedAt()).build();
    }

    private ClassMemberResponse toClassMember(ClassEnrollment e) {
        Subject s = e.getSubject();
        return ClassMemberResponse.builder()
                .subjectId(s.getId())
                .studentCode(s.getStudentCode())
                .fullName(s.getFullName())
                .username(s.getLinkedUser() != null ? s.getLinkedUser().getUsername() : null)
                .isTrained(Boolean.TRUE.equals(s.getIsTrained()))
                .joinedAt(e.getJoinedAt())
                .build();
    }

    private AvailableClassResponse toAvailable(ClassRoom c) {
        return AvailableClassResponse.builder()
                .id(c.getId()).code(c.getCode()).name(c.getName()).teacher(c.getTeacher())
                .maxStudents(c.getMaxStudents())
                .currentStudents((int) enrollmentRepository.countByClassRoom_IdAndStatus(c.getId(), EnrollmentStatus.ACTIVE))
                .build();
    }
}
