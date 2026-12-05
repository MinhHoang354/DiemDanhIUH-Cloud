package face_recognition.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;

import java.sql.SQLException;

@Slf4j
public final class ApiErrorSanitizer {
    private ApiErrorSanitizer() {
    }

    public static String friendlyMessage(Throwable error) {
        if (error == null) {
            return "Yêu cầu thất bại. Vui lòng thử lại.";
        }
        Throwable cur = error;
        while (cur != null) {
            if (cur instanceof DataIntegrityViolationException) {
                log.warn("Database integrity violation: {}", cur.getMessage());
                return "Dữ liệu bị trùng lặp hoặc không hợp lệ. Vui lòng kiểm tra lại và thử lại.";
            }
            if (cur instanceof DataAccessException || cur instanceof SQLException) {
                log.warn("Database access error: {}", cur.getMessage());
                return "Không thể lưu dữ liệu vào hệ thống. Vui lòng thử lại sau.";
            }
            cur = cur.getCause();
        }

        String msg = error.getMessage();
        if (msg == null || msg.isBlank()) {
            return "Thao tác thất bại. Vui lòng thử lại.";
        }
        String lower = msg.toLowerCase();
        if (lower.contains("could not execute statement")
                || lower.contains("duplicate key value")
                || lower.contains("sql [")
                || lower.contains("constraint [")
                || lower.contains("org.hibernate.")
                || lower.contains("jdbc")
                || lower.contains("cannot invoke \"")) {
            log.warn("Sanitized internal error message: {}", msg);
            return "Dữ liệu không hợp lệ hoặc bị xung đột trong hệ thống. Vui lòng thử lại.";
        }
        return msg;
    }
}
