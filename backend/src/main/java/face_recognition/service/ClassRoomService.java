package face_recognition.service;

import face_recognition.dto.request.ClassRoomRequest;
import face_recognition.dto.response.ClassRoomResponse;

import face_recognition.dto.response.PagedResponse;
import face_recognition.model.ClassRoom;
import face_recognition.model.AttendanceSession.SessionStatus;
import face_recognition.repository.ClassRoomRepository;
import face_recognition.repository.AttendanceSessionRepository;
import face_recognition.repository.ClassEnrollmentRepository;
import face_recognition.model.EnrollmentStatus;
import face_recognition.specification.ClassRoomSpecification;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class ClassRoomService {

    private final ClassRoomRepository classRoomRepository;
    private final ClassEnrollmentRepository classEnrollmentRepository;
    private final AttendanceSessionRepository attendanceSessionRepository;

    public PagedResponse<ClassRoomResponse> getAll(String search, int page, int size) {
        PageRequest pageable = PageRequest.of(page, size, Sort.by("createdAt").descending());
        Specification<ClassRoom> spec = ClassRoomSpecification.filter(search);
        Page<ClassRoom> result = classRoomRepository.findAll(spec, pageable);
        return PagedResponse.of(result, this::toDTO);
    }

    public ClassRoomResponse getById(Long id) {
        return toDTO(findById(id));
    }

    public ClassRoomResponse create(ClassRoomRequest request) {
        validate(request, null);
        ClassRoom entity = toEntity(request);
        try {
            return toDTO(classRoomRepository.saveAndFlush(entity));
        } catch (DataIntegrityViolationException e) {
            throw new RuntimeException("Mã lớp đã tồn tại!");
        }
    }

    public ClassRoomResponse update(Long id, ClassRoomRequest request) {
        validate(request, id);
        ClassRoom existing = findById(id);
        updateEntity(existing, request);
        try {
            return toDTO(classRoomRepository.saveAndFlush(existing));
        } catch (DataIntegrityViolationException e) {
            throw new RuntimeException("Mã lớp đã tồn tại!");
        }
    }

    @Transactional
    public void delete(Long id) {
        ClassRoom classRoom = classRoomRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp id: " + id));
        if (attendanceSessionRepository.existsByClassRoom_IdAndStatus(id, SessionStatus.OPEN)) {
            throw new RuntimeException("Vui lòng đóng buổi điểm danh đang mở trước khi xóa lớp.");
        }

        attendanceSessionRepository.backfillClassSnapshotsForClassId(id);
        LocalDateTime leftAt = LocalDateTime.now();
        classEnrollmentRepository.markActiveAsLeft(
                id, EnrollmentStatus.ACTIVE, EnrollmentStatus.LEFT, leftAt);

        classRoom.setIsDeleted(true);
        classRoomRepository.save(classRoom);
    }

    @Transactional
    public ClassRoomResponse regenerateJoinCode(Long id) {
        ClassRoom room = findById(id);
        room.setJoinCode(generateUniqueJoinCode());
        return toDTO(classRoomRepository.save(room));
    }

    public String generateUniqueJoinCode() {
        final String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        java.security.SecureRandom random = new java.security.SecureRandom();
        String code;
        do {
            StringBuilder b = new StringBuilder(6);
            for (int i = 0; i < 6; i++) b.append(alphabet.charAt(random.nextInt(alphabet.length())));
            code = b.toString();
        } while (classRoomRepository.countByJoinCodeIncludingDeleted(code) > 0);
        return code;
    }

    // ── map ──────────────────────────────────────────────

    public ClassRoomResponse toDTO(ClassRoom entity) {
        return ClassRoomResponse.builder()
                .id(entity.getId())
                .name(entity.getName())
                .code(entity.getCode())
                .description(entity.getDescription())
                .teacher(entity.getTeacher())
                .maxStudents(entity.getMaxStudents())
                .totalSubjects((int) classEnrollmentRepository.countVisibleActiveMembersByClassId(entity.getId(), EnrollmentStatus.ACTIVE))
                .joinCode(entity.getJoinCode())
                .createdAt(entity.getCreatedAt())
                .build();
    }

    private ClassRoom toEntity(ClassRoomRequest request) {
        return ClassRoom.builder()
                .name(request.getName())
                .code(request.getCode())
                .description(request.getDescription())
                .teacher(request.getTeacher())
                .maxStudents(request.getMaxStudents())
                .joinCode(generateUniqueJoinCode())
                .isDeleted(false)
                .build();
    }

    private void updateEntity(ClassRoom entity, ClassRoomRequest request) {
        entity.setName(request.getName());
        entity.setCode(request.getCode());
        entity.setDescription(request.getDescription());
        entity.setTeacher(request.getTeacher());
        entity.setMaxStudents(request.getMaxStudents());
    }

    // ── internal ─────────────────────────────────────────

    public ClassRoom findById(Long id) {
        return classRoomRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lớp id: " + id));
    }

    private void validate(ClassRoomRequest r, Long excludeId) {
        if (r.getName() == null || r.getName().isBlank())
            throw new RuntimeException("Tên lớp không được để trống!");
        if (r.getCode() == null || r.getCode().isBlank())
            throw new RuntimeException("Mã lớp không được để trống!");
        if (r.getTeacher() == null || r.getTeacher().isBlank())
            throw new RuntimeException("Giáo viên không được để trống!");
        if (r.getMaxStudents() == null || r.getMaxStudents() < 1)
            throw new RuntimeException("Sĩ số tối đa phải lớn hơn 0!");
        long duplicateCount = excludeId == null
                ? classRoomRepository.countByCodeIncludingDeleted(r.getCode())
                : classRoomRepository.countByCodeIncludingDeletedExcludingId(r.getCode(), excludeId);
        if (duplicateCount > 0)
            throw new RuntimeException("Mã lớp đã tồn tại!");
    }
}