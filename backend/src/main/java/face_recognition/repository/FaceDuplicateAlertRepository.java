package face_recognition.repository;

import face_recognition.model.FaceDuplicateAlert;
import face_recognition.model.FaceDuplicateAlertStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FaceDuplicateAlertRepository extends JpaRepository<FaceDuplicateAlert, Long> {
    Optional<FaceDuplicateAlert> findByRequestSubjectIdAndOwnerSubjectId(Long requestId, Long ownerId);
    List<FaceDuplicateAlert> findByRequestSubjectIdOrderByLastDetectedAtDesc(Long requestId);
    List<FaceDuplicateAlert> findByOwnerSubjectIdAndStatus(Long ownerId, FaceDuplicateAlertStatus status);
    List<FaceDuplicateAlert> findByRequestSubjectIdAndStatusIn(
            Long requestId, List<FaceDuplicateAlertStatus> statuses);
}
