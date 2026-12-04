package face_recognition.service;

import face_recognition.model.*;
import face_recognition.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ClassEnrollmentMigrationService {
    private final SubjectRepository subjectRepository;
    private final ClassRoomRepository classRoomRepository;
    private final ClassEnrollmentRepository enrollmentRepository;
    private final ClassRoomService classRoomService;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void migrateLegacyClassLinks() {
        // Reconcile stale memberships left behind by earlier soft-deleted students.
        enrollmentRepository.markDeletedSubjectEnrollmentsLeft();

        for (ClassRoom room : classRoomRepository.findAll()) {
            if (room.getJoinCode() == null || room.getJoinCode().isBlank()) {
                room.setJoinCode(classRoomService.generateUniqueJoinCode());
                classRoomRepository.save(room);
            }
        }
        for (Subject subject : subjectRepository.findAll()) {
            ClassRoom legacy = subject.getClassRoom();
            if (legacy == null || subject.getId() == null || legacy.getId() == null) continue;
            if (!enrollmentRepository.existsBySubject_IdAndClassRoom_Id(subject.getId(), legacy.getId())) {
                enrollmentRepository.save(ClassEnrollment.builder()
                        .subject(subject)
                        .classRoom(legacy)
                        .status(EnrollmentStatus.ACTIVE)
                        .joinedAt(subject.getCreatedAt())
                        .build());
            }
        }
    }
}
