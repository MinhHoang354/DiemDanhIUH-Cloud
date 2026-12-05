package face_recognition.controller;

import face_recognition.config.ApiErrorSanitizer;

import face_recognition.dto.request.JoinClassRequest;
import face_recognition.service.ClassEnrollmentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/student/classes")
@RequiredArgsConstructor
public class StudentClassController {
    private final ClassEnrollmentService service;

    @GetMapping
    public ResponseEntity<?> myClasses(Authentication authentication) {
        return ResponseEntity.ok(service.getMyActiveClasses(authentication.getName()));
    }

    @GetMapping("/available")
    public ResponseEntity<?> available(@RequestParam(defaultValue="") String search,
                                       @RequestParam(defaultValue="0") int page,
                                       @RequestParam(defaultValue="12") int size) {
        return ResponseEntity.ok(service.getAvailableClasses(search, page, size));
    }

    @PostMapping("/join")
    public ResponseEntity<?> join(Authentication authentication, @RequestBody JoinClassRequest body) {
        try { return ResponseEntity.ok(service.join(authentication.getName(), body)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @PostMapping("/{classId}/leave")
    public ResponseEntity<?> leave(Authentication authentication, @PathVariable Long classId) {
        try { service.leave(authentication.getName(), classId); return ResponseEntity.ok(Map.of("message", "Đã rời lớp.")); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }
}
