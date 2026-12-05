package face_recognition.specification;

import face_recognition.model.AttendanceRecord;
import jakarta.persistence.criteria.JoinType;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.time.YearMonth;

@UtilityClass
public class AttendanceRecordSpecification {

    public Specification<AttendanceRecord> filter(
            Long subjectId, Long classId, Integer month, Integer year) {
        return filter(subjectId, classId, month, year, null, null, null);
    }

    public Specification<AttendanceRecord> filter(
            Long subjectId, Long classId, Integer month, Integer year,
            String search, String status) {
        return filter(subjectId, classId, month, year, search, status, null);
    }

    public Specification<AttendanceRecord> filter(
            Long subjectId, Long classId, Integer month, Integer year,
            String search, String status, Long ownerUserId) {

        return (root, query, cb) -> {
            var pred = cb.conjunction();

            if (ownerUserId != null) {
                var sessionJoin = root.join("session");
                var classJoin = sessionJoin.join("classRoom", JoinType.LEFT);
                var ownerJoin = classJoin.join("owner", JoinType.LEFT);
                var createdByJoin = sessionJoin.join("createdBy", JoinType.LEFT);
                pred = cb.and(pred, cb.or(
                        cb.equal(ownerJoin.get("id"), ownerUserId),
                        cb.and(cb.isNull(classJoin.get("id")), cb.equal(createdByJoin.get("id"), ownerUserId))
                ));
            }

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

            if (month != null && month >= 1 && month <= 12) {
                int targetYear = (year != null && year > 2000) ? year : LocalDateTime.now().getYear();
                YearMonth ym = YearMonth.of(targetYear, month);
                LocalDateTime from = ym.atDay(1).atStartOfDay();
                LocalDateTime to = ym.plusMonths(1).atDay(1).atStartOfDay();
                pred = cb.and(pred,
                        cb.greaterThanOrEqualTo(root.get("session").get("startTime"), from),
                        cb.lessThan(root.get("session").get("startTime"), to)
                );
            } else if (year != null && year > 2000) {
                LocalDateTime from = LocalDateTime.of(year, 1, 1, 0, 0);
                LocalDateTime to = LocalDateTime.of(year + 1, 1, 1, 0, 0);
                pred = cb.and(pred,
                        cb.greaterThanOrEqualTo(root.get("session").get("startTime"), from),
                        cb.lessThan(root.get("session").get("startTime"), to)
                );
            }

            if (StringUtils.hasText(status)) {
                try {
                    AttendanceRecord.AttendanceStatus st =
                            AttendanceRecord.AttendanceStatus.valueOf(status.trim().toUpperCase());
                    pred = cb.and(pred, cb.equal(root.get("status"), st));
                } catch (IllegalArgumentException ignored) {
                }
            }

            if (StringUtils.hasText(search)) {
                String like = "%" + search.trim().toLowerCase() + "%";
                pred = cb.and(pred, cb.or(
                        cb.like(cb.lower(root.get("subject").get("fullName")), like),
                        cb.like(cb.lower(root.get("subject").get("studentCode")), like),
                        cb.like(cb.lower(root.get("session").get("name")), like)
                ));
            }

            return pred;
        };
    }
}
