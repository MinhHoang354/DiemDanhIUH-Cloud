package face_recognition.dto.response;

import face_recognition.model.FaceDuplicateAlertStatus;
import java.time.LocalDateTime;

public record FaceAlertAdminResponse(
        Long id,
        Long requestSubjectId,
        Long ownerSubjectId,
        String ownerFullName,
        String ownerStudentCode,
        FaceDuplicateAlertStatus status,
        Double bestDistance,
        Integer matchedImages,
        LocalDateTime firstDetectedAt,
        LocalDateTime lastDetectedAt
) {
}

