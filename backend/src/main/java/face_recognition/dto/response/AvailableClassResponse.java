package face_recognition.dto.response;

import lombok.*;

@Data @Builder
public class AvailableClassResponse {
    private Long id;
    private String code;
    private String name;
    private String teacher;
    private Integer maxStudents;
    private Integer currentStudents;
}
