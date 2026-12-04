package face_recognition.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ClassMemberCandidateResponse {
    private Long subjectId;
    private String studentCode;
    private String fullName;
    private String username;
    private boolean activeInClass;
}
