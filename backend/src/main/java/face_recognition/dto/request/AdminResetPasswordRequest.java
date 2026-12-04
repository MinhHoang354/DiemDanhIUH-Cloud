package face_recognition.dto.request;

import lombok.Data;

@Data
public class AdminResetPasswordRequest {
    private String newPassword;
    private String confirmPassword;
}
