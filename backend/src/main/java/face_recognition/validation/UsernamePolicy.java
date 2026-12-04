package face_recognition.validation;

import org.springframework.stereotype.Component;

@Component
public class UsernamePolicy {
    public static final String PATTERN = "^[A-Za-z0-9._@-]+$";
    public static final String MESSAGE = "Tên đăng nhập chỉ được chứa chữ cái không dấu, số và các ký tự . _ - @, không được có khoảng trắng.";

    public String normalizeAndValidate(String username) {
        if (username == null || username.isBlank()) throw new RuntimeException("Tên đăng nhập không được để trống!");
        String normalized = username.trim();
        if (!normalized.matches(PATTERN)) throw new RuntimeException(MESSAGE);
        return normalized;
    }
}
