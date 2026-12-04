
package face_recognition.dto.response;

import lombok.Builder;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@Builder
public class ClassRoomResponse {
    private Long id;
    private String name;
    private String code;
    private String description;
    private String teacher;
    private Integer maxStudents;
    private Integer totalSubjects;
    private String joinCode;
    private LocalDateTime createdAt;
}