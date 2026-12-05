package face_recognition.service;

import face_recognition.dto.response.FaceScanStatusResponse;
import face_recognition.model.Subject;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@Service
@RequiredArgsConstructor
public class FaceDuplicateScanService {
    private final PythonFaceService pythonFaceService;
    private final SubjectService subjectService;
    private final FaceDuplicateAlertService alertService;
    private final TeacherScopeService scopeService;

    private final ConcurrentHashMap<String, AtomicBoolean> runningByUser = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, FaceScanStatusResponse> statusByUser = new ConcurrentHashMap<>();

    public FaceScanStatusResponse startScan() {
        return startScan(null);
    }

    public FaceScanStatusResponse startScan(Authentication auth) {
        String key = scopeKey(auth);
        Long ownerId = scopeService.scopedOwnerIdOrNull(auth);

        List<Subject> trainedSubjects = subjectService.findAllScoped(ownerId).stream()
                .filter(subject -> subject.getFaceLabel() != null && Boolean.TRUE.equals(subject.getIsTrained()))
                .toList();

        if (trainedSubjects.size() < 2) {
            FaceScanStatusResponse done = new FaceScanStatusResponse(
                    "COMPLETED",
                    trainedSubjects.size(),
                    trainedSubjects.size(),
                    0,
                    trainedSubjects.isEmpty()
                            ? "Chưa có sinh viên nào đăng ký khuôn mặt trong phạm vi quản lý của bạn."
                            : "Hiện chỉ có 1 sinh viên đã đăng ký khuôn mặt, không có trùng lặp."
            );
            statusByUser.put(key, done);
            return done;
        }

        AtomicBoolean running = runningByUser.computeIfAbsent(key, ignored -> new AtomicBoolean(false));
        if (!running.compareAndSet(false, true)) {
            return statusByUser.getOrDefault(key, FaceScanStatusResponse.idle());
        }

        FaceScanStatusResponse starting = new FaceScanStatusResponse(
                "RUNNING", 0, trainedSubjects.size(), 0, "Đang quét khuôn mặt trùng...");
        statusByUser.put(key, starting);

        CompletableFuture.runAsync(() -> runScan(key, running, trainedSubjects));
        return starting;
    }

    public FaceScanStatusResponse getStatus() {
        return getStatus(null);
    }

    public FaceScanStatusResponse getStatus(Authentication auth) {
        return statusByUser.getOrDefault(scopeKey(auth), FaceScanStatusResponse.idle());
    }

    private String scopeKey(Authentication auth) {
        Authentication effective = scopeService.resolveAuth(auth);
        return (effective != null && effective.getName() != null) ? effective.getName().toLowerCase() : "global";
    }

    private void runScan(String key, AtomicBoolean running, List<Subject> subjects) {
        try {
            List<Map<String, Object>> payload = subjects.stream()
                    .map(subject -> Map.<String, Object>of(
                            "id", subject.getId(),
                            "label", subject.getFaceLabel(),
                            "createdAt", subject.getCreatedAt() != null ? subject.getCreatedAt().toString() : ""
                    ))
                    .toList();
            PythonFaceService.DuplicateScanResult result = pythonFaceService.scanDuplicates(payload);
            if (result != null && "RUNNING".equals(result.status())) {
                statusByUser.put(key, new FaceScanStatusResponse(
                        "FAILED", 0, subjects.size(), 0,
                        "Dịch vụ nhận diện đang thực hiện một lượt quét khác. Vui lòng thử lại."));
                return;
            }
            int pairCount = 0;
            if (result != null && result.pairs() != null) {
                for (PythonFaceService.DuplicatePair pair : result.pairs()) {
                    Subject first = subjectService.findByFaceLabel(pair.requestLabel()).orElse(null);
                    Subject second = subjectService.findByFaceLabel(pair.ownerLabel()).orElse(null);
                    if (first == null || second == null) {
                        continue;
                    }
                    Subject owner = earlier(first, second);
                    Subject request = owner == first ? second : first;
                    alertService.recordDuplicate(
                            request, owner, pair.bestDistance(), pair.matchedImages());
                    pairCount++;
                }
            }
            int processed = result == null || result.processed() == null ? 0 : result.processed();
            statusByUser.put(key, new FaceScanStatusResponse(
                    "COMPLETED", processed, subjects.size(), pairCount,
                    pairCount > 0
                            ? "Đã quét xong, phát hiện " + pairCount + " cặp cần kiểm tra."
                            : "Đã quét xong (" + processed + "/" + subjects.size() + " sinh viên), không phát hiện trùng lặp."));
        } catch (Exception error) {
            statusByUser.put(key, new FaceScanStatusResponse(
                    "FAILED", 0, subjects.size(), 0,
                    "Không thể quét khuôn mặt trùng. Vui lòng thử lại."));
        } finally {
            running.set(false);
        }
    }

    private Subject earlier(Subject first, Subject second) {
        Comparator<Subject> comparator = Comparator
                .comparing(Subject::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(Subject::getId);
        return comparator.compare(first, second) <= 0 ? first : second;
    }
}
