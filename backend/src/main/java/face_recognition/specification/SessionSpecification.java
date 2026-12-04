package face_recognition.specification;

import face_recognition.model.AttendanceSession;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

@UtilityClass
public class SessionSpecification {

    public Specification<AttendanceSession> filter(String search, String status, Long classId) {
        return (root, query, cb) -> {
            var pred = cb.conjunction();

            if (StringUtils.hasText(search)) {
                String like = "%" + search.toLowerCase() + "%";
                pred = cb.and(pred, cb.or(
                        cb.like(cb.lower(root.get("name")),     like),
                        cb.like(cb.lower(root.get("location")), like)
                ));
            }

            if (StringUtils.hasText(status)) {
                pred = cb.and(pred,
                        cb.equal(root.get("status"),
                                AttendanceSession.SessionStatus.valueOf(status))
                );
            }

            if (classId != null) {
                pred = cb.and(pred,
                        cb.equal(root.get("classRoom").get("id"), classId)
                );
            }

            return pred;
        };
    }
}