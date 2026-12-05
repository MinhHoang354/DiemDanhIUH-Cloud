package face_recognition.controller;

import face_recognition.dto.response.FaceDataAdminResponse;
import face_recognition.dto.response.FaceScanStatusResponse;
import face_recognition.service.FaceDataService;
import face_recognition.service.FaceDuplicateScanService;
import face_recognition.service.FaceOperationException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminFaceController {
    private final FaceDataService faceDataService;
    private final FaceDuplicateScanService scanService;

    @GetMapping("/subjects/{id}/face-data")
    public ResponseEntity<?> getFaceData(@PathVariable Long id, Authentication authentication) {
        try {
            FaceDataAdminResponse result = faceDataService.getAdminFaceData(id, authentication);
            return ResponseEntity.ok(result);
        } catch (FaceOperationException error) {
            return errorResponse(error);
        } catch (RuntimeException error) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", error.getMessage()));
        }
    }

    @DeleteMapping("/subjects/{id}/face-data")
    public ResponseEntity<?> deleteFaceData(@PathVariable Long id, Authentication authentication) {
        try {
            faceDataService.resetFaceData(id, authentication);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "Đã xóa dữ liệu khuôn mặt."
            ));
        } catch (FaceOperationException error) {
            return errorResponse(error);
        } catch (RuntimeException error) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", error.getMessage()));
        }
    }

    @PostMapping("/face-duplicates/scan")
    public ResponseEntity<FaceScanStatusResponse> startScan(Authentication authentication) {
        return ResponseEntity.accepted().body(scanService.startScan(authentication));
    }

    @GetMapping("/face-duplicates/scan/status")
    public FaceScanStatusResponse getScanStatus(Authentication authentication) {
        return scanService.getStatus(authentication);
    }

    private ResponseEntity<?> errorResponse(FaceOperationException error) {
        return ResponseEntity.status(error.getStatus()).body(Map.of(
                "success", false,
                "code", error.getCode(),
                "message", error.getMessage()
        ));
    }
}
