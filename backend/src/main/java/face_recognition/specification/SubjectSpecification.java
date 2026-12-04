// SubjectSpecification.java
package face_recognition.specification;

import face_recognition.model.Subject;
import jakarta.persistence.criteria.Predicate;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

@UtilityClass
public class SubjectSpecification {

    public Specification<Subject> filter(String search, Long classId) {
        return (root, query, cb) -> {
            Predicate predicate = cb.conjunction();

            if (StringUtils.hasText(search)) {
                String like = "%" + search.toLowerCase() + "%";
                predicate = cb.and(predicate, cb.or(
                        cb.like(cb.lower(root.get("fullName")),    like),
                        cb.like(cb.lower(root.get("studentCode")), like),
                        cb.like(cb.lower(root.get("phone")),       like),
                        cb.like(cb.lower(root.get("email")),       like)
                ));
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