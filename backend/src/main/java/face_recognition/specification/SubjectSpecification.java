package face_recognition.specification;

import face_recognition.model.Subject;
import jakarta.persistence.criteria.Predicate;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

@UtilityClass
public class SubjectSpecification {

    public Specification<Subject> filter(String search, Long classId) {
        return filter(search, classId, null);
    }

    public Specification<Subject> filter(String search, Long classId, Boolean trained) {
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
                var enrollment = root.join("enrollments");
                predicate = cb.and(predicate,
                        cb.equal(enrollment.get("classRoom").get("id"), classId),
                        cb.equal(enrollment.get("status"), face_recognition.model.EnrollmentStatus.ACTIVE)
                );
                query.distinct(true);
            }

            return predicate;
        };
    }
}
