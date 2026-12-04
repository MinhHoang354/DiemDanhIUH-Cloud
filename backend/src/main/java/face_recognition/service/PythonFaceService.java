package face_recognition.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class PythonFaceService {
    private final WebClient pythonWebClient;
    private final String internalKey;
    private final Duration timeout;

    public PythonFaceService(
            WebClient pythonWebClient,
            @Value("${python.service.internal-key}") String internalKey,
            @Value("${python.service.timeout-seconds:30}") long timeoutSeconds
    ) {
        this.pythonWebClient = pythonWebClient;
        this.internalKey = internalKey;
        this.timeout = Duration.ofSeconds(timeoutSeconds);
    }

    public record FaceCheckResult(
            String duplicateStatus,
            Integer ownerLabel,
            Double bestDistance,
            Integer matchedImages,
            Integer imageCount,
            String message,
            Map<String, Object> quality
    ) {
    }

    public record DuplicatePair(
            Integer requestLabel,
            Integer ownerLabel,
            Double bestDistance,
            Integer matchedImages
    ) {
    }

    public record DuplicateScanResult(
            String status,
            Integer processed,
            Integer total,
            List<DuplicatePair> pairs
    ) {
    }

    public static class PythonFaceException extends RuntimeException {
        private final String code;
        private final Map<String, Object> detail;

        public PythonFaceException(String message, String code, Map<String, Object> detail) {
            super(message);
            this.code = code;
            this.detail = detail;
        }

        public String getCode() {
            return code;
        }

        public Map<String, Object> getDetail() {
            return detail;
        }
    }

    public FaceCheckResult trainSubject(int subjectLabel, boolean discardOnDuplicate) {
        return pythonWebClient.post().uri(uriBuilder -> uriBuilder
                        .path("/train/" + subjectLabel)
                        .queryParam("discard_on_duplicate", discardOnDuplicate)
                        .build())
                .header("X-Internal-Key", internalKey)
                .retrieve().onStatus(status -> status.isError(), this::toException)
                .bodyToMono(FaceCheckResult.class).timeout(timeout.multipliedBy(4)).block();
    }

    public FaceCheckResult collectFace(String base64Image, int subjectLabel) {
        return pythonWebClient.post().uri("/collect")
                .header("X-Internal-Key", internalKey)
                .bodyValue(Map.of("image", base64Image, "subjectLabel", subjectLabel))
                .retrieve().onStatus(status -> status.isError(), this::toException)
                .bodyToMono(FaceCheckResult.class).timeout(timeout).block();
    }

    public Map recognize(String base64Image) {
        return pythonWebClient.post().uri("/recognize")
                .header("X-Internal-Key", internalKey)
                .bodyValue(Map.of("image", base64Image))
                .retrieve().onStatus(status -> status.isError(), this::toException)
                .bodyToMono(Map.class).timeout(timeout).block();
    }

    public Map<String, Object> getSubjectQuality(int subjectLabel) {
        return pythonWebClient.get().uri("/quality/subject/" + subjectLabel)
                .header("X-Internal-Key", internalKey)
                .retrieve().onStatus(status -> status.isError(), this::toException)
                .bodyToMono(Map.class).timeout(timeout).block();
    }

    public void deleteSubjectFaces(int subjectLabel) {
        pythonWebClient.delete().uri("/subject/" + subjectLabel)
                .header("X-Internal-Key", internalKey)
                .retrieve().onStatus(status -> status.isError(), this::toException)
                .bodyToMono(Map.class).timeout(timeout).block();
    }

    public int countSubjectFaces(int subjectLabel) {
        Map result = pythonWebClient.get().uri("/subject/" + subjectLabel + "/count")
                .header("X-Internal-Key", internalKey)
                .retrieve().onStatus(status -> status.isError(), this::toException)
                .bodyToMono(Map.class).timeout(timeout).block();
        return ((Number) result.get("count")).intValue();
    }

    public void warmUpAsync() {
        pythonWebClient.get().uri("/health")
                .retrieve()
                .bodyToMono(String.class)
                .timeout(Duration.ofSeconds(45))
                .onErrorResume(ex -> Mono.empty())
                .subscribe();
    }

    public DuplicateScanResult scanDuplicates(List<Map<String, Object>> subjects) {
        return pythonWebClient.post().uri("/duplicates/scan")
                .header("X-Internal-Key", internalKey)
                .bodyValue(Map.of("subjects", subjects))
                .retrieve().onStatus(status -> status.isError(), this::toException)
                .bodyToMono(DuplicateScanResult.class).timeout(timeout.multipliedBy(10)).block();
    }

    @SuppressWarnings("unchecked")
    private Mono<? extends Throwable> toException(ClientResponse response) {
        return response.bodyToMono(Map.class).map(body -> {
            Object rawDetail = body.get("detail");
            Map<String, Object> detail = rawDetail instanceof Map
                    ? (Map<String, Object>) rawDetail
                    : Map.of("message", String.valueOf(rawDetail));
            String code = String.valueOf(detail.getOrDefault("code", "FACE_SERVICE_ERROR"));
            String message = String.valueOf(detail.getOrDefault("message", rawDetail));
            return new PythonFaceException(message, code, detail);
        });
    }
}
