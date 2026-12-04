package face_recognition.dto.request;

import lombok.Data;
import java.util.List;

@Data
public class BulkAddStudentsRequest {
    private List<Long> subjectIds;
}
