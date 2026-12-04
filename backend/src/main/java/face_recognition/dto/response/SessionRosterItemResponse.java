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
public class SessionRosterItemResponse {
    private Long subjectId;
    private String fullName;
    private String studentCode;
    private String username;
    private Boolean isTrained;
    private String attendanceStatus; // PRESENT, LATE, EXCUSED, ABSENT, NOT_CHECKED
    private LocalDateTime checkedAt;
    private String method;
    private String note;
}
