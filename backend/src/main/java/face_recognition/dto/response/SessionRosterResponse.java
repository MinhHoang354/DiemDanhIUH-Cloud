package face_recognition.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SessionRosterResponse {
    private Long sessionId;
    private String sessionName;
    private String sessionStatus;
    private Long classRoomId;
    private String classRoomName;
    private int totalEnrolled;
    private int presentCount;
    private int lateCount;
    private int excusedCount;
    private int absentCount;
    private int notCheckedCount;
    private List<SessionRosterItemResponse> content;
    private int currentPage;
    private int totalPages;
    private long totalElements;
    private int pageSize;
    private boolean hasNext;
    private boolean hasPrevious;
}
