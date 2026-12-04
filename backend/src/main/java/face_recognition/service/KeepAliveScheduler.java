package face_recognition.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

@Slf4j
@Component
public class KeepAliveScheduler {

    private final String keepAliveUrl;
    private final HttpClient httpClient;

    public KeepAliveScheduler(
            @Value("${app.keep-alive-url:${KEEP_ALIVE_URL:}}") String explicitUrl,
            @Value("${RENDER_EXTERNAL_URL:}") String renderExternalUrl
    ) {
        String resolved = explicitUrl == null ? "" : explicitUrl.trim();
        if (resolved.isEmpty() && renderExternalUrl != null && !renderExternalUrl.isBlank()) {
            String base = renderExternalUrl.trim().replaceAll("/+$", "");
            resolved = base + "/health";
        }
        this.keepAliveUrl = resolved;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .build();
    }

    @Scheduled(fixedDelay = 540_000L, initialDelay = 120_000L)
    public void keepSelfAwake() {
        if (keepAliveUrl.isEmpty()) {
            return;
        }
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(keepAliveUrl))
                    .timeout(Duration.ofSeconds(25))
                    .header("User-Agent", "DiemDanhIUH-KeepAlive/1.0")
                    .GET()
                    .build();
            HttpResponse<Void> resp = httpClient.send(req, HttpResponse.BodyHandlers.discarding());
            log.debug("Keep-alive ping {} -> HTTP {}", keepAliveUrl, resp.statusCode());
        } catch (Exception ex) {
            log.debug("Keep-alive ping {} skipped: {}", keepAliveUrl, ex.getMessage());
        }
    }
}
