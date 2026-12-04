package face_recognition.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ClassMemberResponse {
    private Long subjectId;
    private String studentCode;
    private String fullName;
    private String username;
    private Boolean isTrained;
    private LocalDateTime joinedAt;
}
