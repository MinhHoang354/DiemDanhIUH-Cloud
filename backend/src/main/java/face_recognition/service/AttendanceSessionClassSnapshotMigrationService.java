package face_recognition.service;

import face_recognition.repository.AttendanceSessionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AttendanceSessionClassSnapshotMigrationService {
    private final AttendanceSessionRepository sessionRepository;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void migrateClassSnapshots() {
        sessionRepository.backfillClassSnapshots();
    }
}
