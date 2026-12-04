package face_recognition.dto.response;

import java.util.List;

public record FaceDataAdminResponse(
        Long subjectId,
        Boolean isTrained,
        Integer imageCount,
        List<FaceAlertAdminResponse> alerts
) {
}

