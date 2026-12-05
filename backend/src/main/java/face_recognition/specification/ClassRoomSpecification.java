package face_recognition.specification;

import face_recognition.model.ClassRoom;
import jakarta.persistence.criteria.Predicate;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

@UtilityClass
public class ClassRoomSpecification {

    public Specification<ClassRoom> filter(String search) {
        return filter(search, null);
    }

    public Specification<ClassRoom> filter(String search, Long ownerUserId) {
        return (root, query, cb) -> {
            Predicate pred = cb.conjunction();

            if (ownerUserId != null) {
                pred = cb.and(pred, cb.equal(root.get("owner").get("id"), ownerUserId));
            }

            if (StringUtils.hasText(search)) {
                String like = "%" + search.trim().toLowerCase() + "%";
                pred = cb.and(pred, cb.or(
                        cb.like(cb.lower(root.get("name")), like),
                        cb.like(cb.lower(root.get("code")), like),
                        cb.like(cb.lower(root.get("teacher")), like)
                ));
            }

            return pred;
        };
    }
}
