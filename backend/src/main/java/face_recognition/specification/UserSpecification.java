package face_recognition.specification;

import face_recognition.model.ClassEnrollment;
import face_recognition.model.EnrollmentStatus;
import face_recognition.model.Subject;
import face_recognition.model.User;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Subquery;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

@UtilityClass
public class UserSpecification {

    public Specification<User> filter(String search) {
        return filter(search, null);
    }

    public Specification<User> filter(String search, Long ownerUserId) {
        return (root, query, cb) -> {
            Predicate pred = cb.conjunction();

            if (ownerUserId != null) {
                Subquery<Long> studentSub = query.subquery(Long.class);
                var subRoot = studentSub.from(Subject.class);
                var createdByJoin = subRoot.join("createdBy", JoinType.LEFT);

                Subquery<Long> enrollSub = query.subquery(Long.class);
                var eRoot = enrollSub.from(ClassEnrollment.class);
                enrollSub.select(cb.literal(1L)).where(
                        cb.equal(eRoot.get("subject").get("id"), subRoot.get("id")),
                        cb.equal(eRoot.get("status"), EnrollmentStatus.ACTIVE),
                        cb.equal(eRoot.get("classRoom").get("owner").get("id"), ownerUserId)
                );

                studentSub.select(cb.literal(1L)).where(
                        cb.equal(subRoot.get("linkedUser").get("id"), root.get("id")),
                        cb.or(
                                cb.equal(createdByJoin.get("id"), ownerUserId),
                                cb.exists(enrollSub)
                        )
                );

                pred = cb.and(pred,
                        cb.equal(root.get("role"), User.Role.USER),
                        cb.exists(studentSub)
                );
            }

            if (StringUtils.hasText(search)) {
                String like = "%" + search.trim().toLowerCase() + "%";
                pred = cb.and(pred, cb.or(
                        cb.like(cb.lower(root.get("username")), like),
                        cb.like(cb.lower(root.get("fullName")), like),
                        cb.like(cb.lower(root.get("email")), like)
                ));
            }

            return pred;
        };
    }
}
