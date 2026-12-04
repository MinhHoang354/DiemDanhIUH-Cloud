package face_recognition.dto.request;

import lombok.Data;

@Data
public class JoinClassRequest {
    private Long classId;
    private String classCode;
    private String joinCode;
}
