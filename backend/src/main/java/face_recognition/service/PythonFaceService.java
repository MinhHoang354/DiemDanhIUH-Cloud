package face_recognition.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import reactor.core.publisher.Mono;
import reactor.util.retry.Retry;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeoutException;

@Slf4j
@Service
public class PythonFaceService {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final String TRANSIENT_CODE = "FACE_SERVICE_TRANSIENT";

    private final WebClient pythonWebClient;
    private final String internalKey;
    private final Duration timeout;

    public PythonFaceService(
            WebClient pythonWebClient,
            @Value("${python.service.internal-key}") String internalKey,
            @Value("${python.service.timeout-seconds:55}") long timeoutSeconds
    ) {
        this.pythonWebClient = pythonWebClient;
        this.internalKey = internalKey;
        this.timeout = Duration.ofSeconds(Math.max(1L, timeoutSeconds));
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
        return withTransientRetry(
                pythonWebClient.post().uri(uriBuilder -> uriBuilder
                                .path("/train/" + subjectLabel)
                                .queryParam("discard_on_duplicate", discardOnDuplicate)
                                .build())
                        .header("X-Internal-Key", internalKey)
                        .retrieve().onStatus(status -> status.isError(), this::toException)
                        .bodyToMono(FaceCheckResult.class)
                        .timeout(timeout.multipliedBy(4))
        ).block();
    }

    public FaceCheckResult collectFace(String base64Image, int subjectLabel) {
        return withTransientRetry(
                pythonWebClient.post().uri("/collect")
                        .header("X-Internal-Key", internalKey)
                        .bodyValue(Map.of("image", base64Image, "subjectLabel", subjectLabel))
                        .retrieve().onStatus(status -> status.isError(), this::toException)
                        .bodyToMono(FaceCheckResult.class)
                        .timeout(timeout)
        ).block();
    }

    public FaceCheckResult collectFaceBatch(List<String> base64Images, int subjectLabel) {
        return withTransientRetry(
                pythonWebClient.post().uri("/collect-batch")
                        .header("X-Internal-Key", internalKey)
                        .bodyValue(Map.of("images", base64Images, "subjectLabel", subjectLabel))
                        .retrieve().onStatus(status -> status.isError(), this::toException)
                        .bodyToMono(FaceCheckResult.class)
                        .timeout(timeout)
        ).block();
    }

    public Map recognize(String base64Image) {
        return withTransientRetry(
                pythonWebClient.post().uri("/recognize")
                        .header("X-Internal-Key", internalKey)
                        .bodyValue(Map.of("image", base64Image))
                        .retrieve().onStatus(status -> status.isError(), this::toException)
                        .bodyToMono(Map.class)
                        .timeout(timeout)
        ).block();
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> getSubjectQuality(int subjectLabel) {
        return withTransientRetry(
                pythonWebClient.get().uri("/quality/subject/" + subjectLabel)
                        .header("X-Internal-Key", internalKey)
                        .retrieve().onStatus(status -> status.isError(), this::toException)
                        .bodyToMono(Map.class)
                        .timeout(timeout)
        ).block();
    }

    public void deleteSubjectFaces(int subjectLabel) {
        withTransientRetry(
                pythonWebClient.delete().uri("/subject/" + subjectLabel)
                        .header("X-Internal-Key", internalKey)
                        .retrieve().onStatus(status -> status.isError(), this::toException)
                        .bodyToMono(Map.class)
                        .timeout(timeout)
        ).block();
    }

    public void deleteSubjectFacesBestEffort(int subjectLabel) {
        try {
            deleteSubjectFaces(subjectLabel);
        } catch (Exception ex) {
            log.warn("Best-effort cleanup failed for face_label={}: {}", subjectLabel, ex.getMessage());
        }
    }

    public int countSubjectFaces(int subjectLabel) {
        Map result = withTransientRetry(
                pythonWebClient.get().uri("/subject/" + subjectLabel + "/count")
                        .header("X-Internal-Key", internalKey)
                        .retrieve().onStatus(status -> status.isError(), this::toException)
                        .bodyToMono(Map.class)
                        .timeout(timeout)
        ).block();
        Object count = result != null ? result.get("count") : null;
        return count instanceof Number n ? n.intValue() : 0;
    }

    public void warmUpAsync() {
        pythonWebClient.get().uri("/health")
                .retrieve()
                .bodyToMono(String.class)
                .timeout(Duration.ofSeconds(50))
                .doOnSuccess(ignored -> log.debug("Face service warmup ping OK"))
                .onErrorResume(ex -> {
                    log.debug("Face service warmup ping skipped: {}", ex.getMessage());
                    return Mono.empty();
                })
                .subscribe();
    }

    @Scheduled(fixedDelay = 480_000L, initialDelay = 20_000L)
    public void scheduledKeepWarm() {
        warmUpAsync();
    }

    public DuplicateScanResult scanDuplicates(List<Map<String, Object>> subjects) {
        return withTransientRetry(
                pythonWebClient.post().uri("/duplicates/scan")
                        .header("X-Internal-Key", internalKey)
                        .bodyValue(Map.of("subjects", subjects))
                        .retrieve().onStatus(status -> status.isError(), this::toException)
                        .bodyToMono(DuplicateScanResult.class)
                        .timeout(timeout.multipliedBy(10))
        ).block();
    }

    private <T> Mono<T> withTransientRetry(Mono<T> mono) {
        return mono.retryWhen(
                Retry.backoff(2, Duration.ofSeconds(2))
                        .maxBackoff(Duration.ofSeconds(6))
                        .filter(this::isTransientError)
                        .onRetryExhaustedThrow((spec, signal) -> signal.failure())
        );
    }

    private boolean isTransientError(Throwable ex) {
        if (ex instanceof PythonFaceException pfe) {
            return TRANSIENT_CODE.equals(pfe.getCode());
        }
        if (ex instanceof WebClientRequestException || ex instanceof TimeoutException) {
            return true;
        }
        Throwable cause = ex.getCause();
        return cause instanceof TimeoutException || cause instanceof java.io.IOException;
    }

    @SuppressWarnings("unchecked")
    private Mono<? extends Throwable> toException(ClientResponse response) {
        int statusCode = response.statusCode().value();
        return response.bodyToMono(String.class).defaultIfEmpty("").map(rawBody -> {
            String trimmed = rawBody == null ? "" : rawBody.trim();
            if (trimmed.startsWith("{")) {
                try {
                    Map<String, Object> body = JSON.readValue(trimmed, new TypeReference<>() {});
                    Object rawDetail = body.get("detail");
                    Map<String, Object> detail = rawDetail instanceof Map
                            ? (Map<String, Object>) rawDetail
                            : Map.of("message", String.valueOf(rawDetail != null ? rawDetail : trimmed));
                    String code = String.valueOf(detail.getOrDefault("code",
                            isTransientStatus(statusCode) ? TRANSIENT_CODE : "FACE_SERVICE_ERROR"));
                    String message = String.valueOf(detail.getOrDefault("message", rawDetail != null ? rawDetail : trimmed));
                    return new PythonFaceException(message, code, detail);
                } catch (Exception ignored) {
                    // Fall through to non-JSON handling
                }
            }
            String code = isTransientStatus(statusCode) ? TRANSIENT_CODE : "FACE_SERVICE_ERROR";
            String message = "Face service returned HTTP " + statusCode;
            return new PythonFaceException(message, code, Map.of("status", statusCode, "message", message));
        });
    }

    private boolean isTransientStatus(int statusCode) {
        return statusCode == 502 || statusCode == 503 || statusCode == 504 || statusCode == 429;
    }
}
