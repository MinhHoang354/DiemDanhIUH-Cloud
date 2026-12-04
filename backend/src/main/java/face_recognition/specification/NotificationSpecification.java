package face_recognition.specification;

import face_recognition.model.Notification;
import jakarta.persistence.criteria.Predicate;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@UtilityClass
public class NotificationSpecification {

    public Specification<Notification> withFilters(String search, String status) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (search != null && !search.isBlank()) {
                String like = "%" + search.trim().toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("title")), like),
                        cb.like(cb.lower(root.get("content")), like)
                ));
            }

            if (status != null) {
                LocalDateTime now = LocalDateTime.now();
                switch (status) {
                    case "active" -> predicates.add(cb.and(
                            cb.isTrue(root.get("isActive")),
                            cb.or(cb.isNull(root.get("expiredAt")), cb.greaterThan(root.get("expiredAt"), now))
                    ));
                    case "expired" -> predicates.add(cb.or(
                            cb.isFalse(root.get("isActive")),
                            cb.and(cb.isNotNull(root.get("expiredAt")), cb.lessThanOrEqualTo(root.get("expiredAt"), now))
                    ));
                    default -> { /* "all" -> no filter */ }
                }
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}