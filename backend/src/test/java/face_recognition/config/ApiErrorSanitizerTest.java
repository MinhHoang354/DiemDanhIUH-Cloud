package face_recognition.config;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import static org.junit.jupiter.api.Assertions.*;

class ApiErrorSanitizerTest {

    @Test
    void sanitizesRawDuplicateKeyHibernateException() {
        RuntimeException ex = new RuntimeException(
                "could not execute statement [ERROR: duplicate key value violates unique constraint \"schedules_pkey\" Detail: Key (id)=(2) already exists.]");
        String msg = ApiErrorSanitizer.friendlyMessage(ex);
        assertFalse(msg.contains("schedules_pkey"));
        assertFalse(msg.contains("could not execute statement"));
        assertTrue(msg.contains("Dữ liệu"));
    }

    @Test
    void sanitizesSpringDataIntegrityException() {
        var ex = new DataIntegrityViolationException("constraint [schedules_pkey]");
        String msg = ApiErrorSanitizer.friendlyMessage(ex);
        assertFalse(msg.contains("schedules_pkey"));
        assertTrue(msg.contains("trùng lặp"));
    }

    @Test
    void preservesFriendlyVietnameseDomainMessage() {
        RuntimeException ex = new RuntimeException("Giờ kết thúc phải sau giờ bắt đầu!");
        assertEquals("Giờ kết thúc phải sau giờ bắt đầu!", ApiErrorSanitizer.friendlyMessage(ex));
    }
}
