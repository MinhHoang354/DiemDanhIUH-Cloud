package face_recognition.specification;

import face_recognition.model.AttendanceSession;
import jakarta.persistence.criteria.JoinType;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

@UtilityClass
public class SessionSpecification {

    public Specification<AttendanceSession> filter(String search, String status, Long classId) {
        return filter(search, status, classId, null);
    }

    public Specification<AttendanceSession> filter(String search, String status, Long classId, Long ownerUserId) {
        return (root, query, cb) -> {
            var pred = cb.conjunction();

            if (ownerUserId != null) {
                var classJoin = root.join("classRoom", JoinType.LEFT);
                var ownerJoin = classJoin.join("owner", JoinType.LEFT);
                var createdByJoin = root.join("createdBy", JoinType.LEFT);
                pred = cb.and(pred, cb.or(
                        cb.equal(ownerJoin.get("id"), ownerUserId),
                        cb.and(cb.isNull(classJoin.get("id")), cb.equal(createdByJoin.get("id"), ownerUserId))
                ));
            }

            if (StringUtils.hasText(search)) {
                String like = "%" + search.trim().toLowerCase() + "%";
                pred = cb.and(pred, cb.or(
                        cb.like(cb.lower(root.get("name")), like),
                        cb.like(cb.lower(root.get("location")), like)
                ));
            }

            if (StringUtils.hasText(status)) {
                pred = cb.and(pred,
                        cb.equal(root.get("status"),
                                AttendanceSession.SessionStatus.valueOf(status.trim().toUpperCase()))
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
