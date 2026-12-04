package face_recognition.dto.request;

import lombok.Data;

@Data
public class ManualAttendanceRequest {
    private Long sessionId;
    private Long subjectId;
    private String status; // PRESENT, LATE, EXCUSED, ABSENT
    private String note;
}
