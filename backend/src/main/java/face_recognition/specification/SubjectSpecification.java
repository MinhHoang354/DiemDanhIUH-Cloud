package face_recognition.specification;

import face_recognition.model.ClassEnrollment;
import face_recognition.model.EnrollmentStatus;
import face_recognition.model.Subject;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Subquery;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

@UtilityClass
public class SubjectSpecification {

    public Specification<Subject> filter(String search, Long classId) {
        return filter(search, classId, null, null);
    }

    public Specification<Subject> filter(String search, Long classId, Boolean trained) {
        return filter(search, classId, trained, null);
    }

    public Specification<Subject> filter(String search, Long classId, Boolean trained, Long ownerUserId) {
        return (root, query, cb) -> {
            Predicate predicate = cb.conjunction();

            if (StringUtils.hasText(search)) {
                String like = "%" + search.trim().toLowerCase() + "%";
                predicate = cb.and(predicate, cb.or(
                        cb.like(cb.lower(root.get("fullName")), like),
                        cb.like(cb.lower(root.get("studentCode")), like),
                        cb.like(cb.lower(root.get("phone")), like),
                        cb.like(cb.lower(root.get("email")), like)
                ));
            }

            if (trained != null) {
                if (Boolean.TRUE.equals(trained)) {
                    predicate = cb.and(predicate, cb.isTrue(root.get("isTrained")));
                } else {
                    predicate = cb.and(predicate, cb.or(
                            cb.isFalse(root.get("isTrained")),
                            cb.isNull(root.get("isTrained"))
                    ));
                }
            }

            if (classId != null) {
                Subquery<Long> classSub = query.subquery(Long.class);
                var eRoot = classSub.from(ClassEnrollment.class);
                var classJoin = eRoot.join("classRoom");
                Predicate enrollPred = cb.and(
                        cb.equal(eRoot.get("subject").get("id"), root.get("id")),
                        cb.equal(classJoin.get("id"), classId),
                        cb.equal(eRoot.get("status"), EnrollmentStatus.ACTIVE)
                );
                if (ownerUserId != null) {
                    enrollPred = cb.and(enrollPred, cb.equal(classJoin.get("owner").get("id"), ownerUserId));
                }
                classSub.select(cb.literal(1L)).where(enrollPred);
                predicate = cb.and(predicate, cb.exists(classSub));
            } else if (ownerUserId != null) {
                Subquery<Long> ownerEnrollSub = query.subquery(Long.class);
                var eRoot = ownerEnrollSub.from(ClassEnrollment.class);
                var classJoin = eRoot.join("classRoom");
                ownerEnrollSub.select(cb.literal(1L)).where(
                        cb.equal(eRoot.get("subject").get("id"), root.get("id")),
                        cb.equal(eRoot.get("status"), EnrollmentStatus.ACTIVE),
                        cb.equal(classJoin.get("owner").get("id"), ownerUserId)
                );
                var createdByJoin = root.join("createdBy", JoinType.LEFT);
                predicate = cb.and(predicate, cb.or(
                        cb.exists(ownerEnrollSub),
                        cb.equal(createdByJoin.get("id"), ownerUserId)
                ));
            }

            return predicate;
        };
    }
}
