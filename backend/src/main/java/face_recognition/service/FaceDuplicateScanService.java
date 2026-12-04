package face_recognition.service;

import face_recognition.dto.response.FaceScanStatusResponse;
import face_recognition.model.Subject;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@Service
@RequiredArgsConstructor
public class FaceDuplicateScanService {
    private final PythonFaceService pythonFaceService;
    private final SubjectService subjectService;
    private final FaceDuplicateAlertService alertService;

    private final AtomicBoolean running = new AtomicBoolean(false);
    private final AtomicReference<FaceScanStatusResponse> status =
            new AtomicReference<>(FaceScanStatusResponse.idle());

    public FaceScanStatusResponse startScan() {
        if (!running.compareAndSet(false, true)) {
            return status.get();
        }

        List<Subject> subjects = subjectService.findAll().stream()
                .filter(subject -> subject.getFaceLabel() != null)
                .toList();
        status.set(new FaceScanStatusResponse(
                "RUNNING", 0, subjects.size(), 0, "Đang quét khuôn mặt trùng..."));

        CompletableFuture.runAsync(() -> runScan(subjects));
        return status.get();
    }

    public FaceScanStatusResponse getStatus() {
        return status.get();
    }

    private void runScan(List<Subject> subjects) {
        try {
            List<Map<String, Object>> payload = subjects.stream()
                    .map(subject -> Map.<String, Object>of(
                            "id", subject.getId(),
                            "label", subject.getFaceLabel(),
                            "createdAt", subject.getCreatedAt().toString()
                    ))
                    .toList();
            PythonFaceService.DuplicateScanResult result = pythonFaceService.scanDuplicates(payload);
            if (result != null && "RUNNING".equals(result.status())) {
                status.set(new FaceScanStatusResponse(
                        "FAILED", 0, subjects.size(), 0,
                        "Python service đang thực hiện một lượt quét khác. Vui lòng thử lại."));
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
            status.set(new FaceScanStatusResponse(
                    "COMPLETED", processed, subjects.size(), pairCount,
                    "Đã quét xong, phát hiện " + pairCount + " cặp cần kiểm tra."));
        } catch (Exception error) {
            status.set(new FaceScanStatusResponse(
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
