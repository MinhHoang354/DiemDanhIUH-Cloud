package face_recognition.service;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.reactive.function.client.ClientResponse;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class PythonFaceServiceTest {

    @Test
    void collectSendsInternalKeyAndMapsTypedResult() {
        AtomicReference<String> key = new AtomicReference<>();
        WebClient client = WebClient.builder().exchangeFunction(request -> {
            key.set(request.headers().getFirst("X-Internal-Key"));
            return Mono.just(ClientResponse.create(HttpStatus.OK)
                    .header("Content-Type", "application/json")
                    .body("{\"duplicateStatus\":\"CLEAR\",\"imageCount\":1,\"message\":\"ok\"}")
                    .build());
        }).build();
        PythonFaceService service = new PythonFaceService(client, "secret", 2);

        PythonFaceService.FaceCheckResult result = service.collectFace("image", 7);

        assertEquals("secret", key.get());
        assertEquals("CLEAR", result.duplicateStatus());
        assertEquals(1, result.imageCount());
    }

    @Test
    void duplicateErrorKeepsStableCodeAndPrivateDetail() {
        WebClient client = WebClient.builder().exchangeFunction(request -> Mono.just(
                ClientResponse.create(HttpStatus.CONFLICT)
                        .header("Content-Type", "application/json")
                        .body("{\"detail\":{\"code\":\"FACE_DUPLICATE\",\"ownerLabel\":8,\"message\":\"duplicate\"}}")
                        .build()
        )).build();
        PythonFaceService service = new PythonFaceService(client, "secret", 2);

        PythonFaceService.PythonFaceException error = assertThrows(
                PythonFaceService.PythonFaceException.class,
                () -> service.collectFace("image", 7)
        );

        assertEquals("FACE_DUPLICATE", error.getCode());
        assertEquals(8, ((Number) error.getDetail().get("ownerLabel")).intValue());
    }
    @Test
    void trainAllowsMoreTimeThanSingleFrameRequests() {
        WebClient client = WebClient.builder().exchangeFunction(request ->
                Mono.delay(Duration.ofMillis(1300)).map(ignored ->
                        ClientResponse.create(HttpStatus.OK)
                                .header("Content-Type", "application/json")
                                .body("{\"duplicateStatus\":\"CLEAR\",\"message\":\"ok\"}")
                                .build()
                )
        ).build();
        PythonFaceService service = new PythonFaceService(client, "secret", 1);

        assertEquals("CLEAR", service.trainSubject(7, false).duplicateStatus());
    }

    @Test
    void recognizeUsesThresholdFreeContract() {
        AtomicReference<String> path = new AtomicReference<>();
        WebClient client = WebClient.builder().exchangeFunction(request -> {
            path.set(request.url().getPath());
            return Mono.just(ClientResponse.create(HttpStatus.OK)
                    .header("Content-Type", "application/json")
                    .body("{\"recognized\":false,\"code\":\"FACE_NOT_RECOGNIZED\",\"message\":\"Không nhận ra khuôn mặt.\"}")
                    .build());
        }).build();
        PythonFaceService service = new PythonFaceService(client, "secret", 2);

        java.util.Map result = service.recognize("image");

        assertEquals("/recognize", path.get());
        assertEquals(Boolean.FALSE, result.get("recognized"));
        assertEquals("FACE_NOT_RECOGNIZED", result.get("code"));
    }

    @Test
    void retriesHtmlBadGatewayDuringColdStart() {
        java.util.concurrent.atomic.AtomicInteger attempts = new java.util.concurrent.atomic.AtomicInteger(0);
        WebClient client = WebClient.builder().exchangeFunction(request -> {
            if (attempts.incrementAndGet() == 1) {
                return Mono.just(ClientResponse.create(HttpStatus.BAD_GATEWAY)
                        .header("Content-Type", "text/html")
                        .body("<html><body>502 Bad Gateway</body></html>")
                        .build());
            }
            return Mono.just(ClientResponse.create(HttpStatus.OK)
                    .header("Content-Type", "application/json")
                    .body("{\"count\":0}")
                    .build());
        }).build();
        PythonFaceService service = new PythonFaceService(client, "secret", 5);

        assertEquals(0, service.countSubjectFaces(7));
        assertEquals(2, attempts.get());
    }

}

