package face_recognition.dto.response;

import lombok.*;
import java.time.LocalDateTime;

@Data @Builder
public class StudentClassResponse {
    private Long enrollmentId;
    private Long classId;
    private String classCode;
    private String className;
    private String teacher;
    private String status;
    private LocalDateTime joinedAt;
}
