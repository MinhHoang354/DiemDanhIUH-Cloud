package face_recognition.specification;

import face_recognition.model.AttendanceRecord;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;

@UtilityClass
public class AttendanceRecordSpecification {

    public Specification<AttendanceRecord> filter(
            Long subjectId, Long classId, Integer month, Integer year) {

        return (root, query, cb) -> {
            var pred = cb.conjunction();

            if (subjectId != null) {
                pred = cb.and(pred,
                        cb.equal(root.get("subject").get("id"), subjectId)
                );
            }

            if (classId != null) {
                pred = cb.and(pred,
                        cb.equal(root.get("session").get("classRoomIdSnapshot"), classId)
                );
            }

            // Lọc theo thời gian của buổi học (session.startTime), KHÔNG dùng checkedAt
            // vì record ABSENT (SYSTEM tạo) có checkedAt = NULL -> sẽ bị loại nếu lọc theo checkedAt
            if (month != null) {
                pred = cb.and(pred,
                        cb.equal(cb.function("MONTH", Integer.class, root.get("session").get("startTime")), month)
                );
            }

            if (year != null) {
                pred = cb.and(pred,
                        cb.equal(cb.function("YEAR", Integer.class, root.get("session").get("startTime")), year)
                );
            }

            return pred;
        };
    }
}