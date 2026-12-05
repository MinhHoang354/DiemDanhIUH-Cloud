package face_recognition.controller;

import face_recognition.service.FaceDataService;
import face_recognition.service.FaceOperationException;
import face_recognition.service.PythonFaceService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/face")
@RequiredArgsConstructor
public class FaceController {
    private final FaceDataService faceDataService;
    private final PythonFaceService pythonFaceService;

    @GetMapping("/warmup")
    public ResponseEntity<?> warmUp() {
        pythonFaceService.warmUpAsync();
        return ResponseEntity.ok(Map.of("warming", true));
    }

    @DeleteMapping("/reset/{subjectId}")
    public ResponseEntity<?> resetFace(@PathVariable Long subjectId, Authentication authentication) {
        try {
            faceDataService.resetOwnFace(subjectId, authentication);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "Đã xóa dữ liệu khuôn mặt cũ, vui lòng quét lại."
            ));
        } catch (FaceOperationException error) {
            return errorResponse(error);
        }
    }

    @PostMapping("/collect/{subjectId}")
    public ResponseEntity<?> collectFace(
            @PathVariable Long subjectId,
            @RequestBody Map<String, String> body,
            Authentication authentication
    ) {
        try {
            FaceDataService.FaceCollectResponse result = faceDataService.collect(
                    subjectId, body.get("image"), authentication);
            return ResponseEntity.ok(result);
        } catch (FaceOperationException error) {
            return errorResponse(error);
        }
    }

    @PostMapping("/collect-batch/{subjectId}")
    @SuppressWarnings("unchecked")
    public ResponseEntity<?> collectFaceBatch(
            @PathVariable Long subjectId,
            @RequestBody Map<String, Object> body,
            Authentication authentication
    ) {
        try {
            Object raw = body != null ? body.get("images") : null;
            java.util.List<String> images = raw instanceof java.util.List<?> list
                    ? list.stream().filter(String.class::isInstance).map(String.class::cast).toList()
                    : java.util.List.of();
            FaceDataService.FaceCollectResponse result = faceDataService.collectBatch(
                    subjectId, images, authentication);
            return ResponseEntity.ok(result);
        } catch (FaceOperationException error) {
            return errorResponse(error);
        }
    }

    @GetMapping("/quality/{subjectId}")
    public ResponseEntity<?> quality(@PathVariable Long subjectId, Authentication authentication) {
        try {
            return ResponseEntity.ok(faceDataService.getSubjectQuality(subjectId, authentication));
        } catch (FaceOperationException error) {
            return errorResponse(error);
        }
    }

    @PostMapping("/train/{subjectId}")
    public ResponseEntity<?> trainSubject(@PathVariable Long subjectId, Authentication authentication) {
        try {
            return ResponseEntity.ok(faceDataService.train(subjectId, authentication));
        } catch (FaceOperationException error) {
            return errorResponse(error);
        }
    }

    private ResponseEntity<?> errorResponse(FaceOperationException error) {
        return ResponseEntity.status(error.getStatus()).body(Map.of(
                "success", false,
                "code", error.getCode(),
                "message", error.getMessage()
        ));
    }
}

