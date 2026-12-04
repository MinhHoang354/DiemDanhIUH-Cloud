// ClassRoomSpecification.java
package face_recognition.specification;

import face_recognition.model.ClassRoom;
import lombok.experimental.UtilityClass;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.util.StringUtils;

@UtilityClass
public class ClassRoomSpecification {

    public Specification<ClassRoom> filter(String search) {
        return (root, query, cb) -> {
            if (!StringUtils.hasText(search)) return cb.conjunction();

            String like = "%" + search.toLowerCase() + "%";
            return cb.or(
                    cb.like(cb.lower(root.get("name")),    like),
                    cb.like(cb.lower(root.get("code")),    like),
                    cb.like(cb.lower(root.get("teacher")), like)
            );
        };
    }
}