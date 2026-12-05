package face_recognition.controller;

import face_recognition.config.ApiErrorSanitizer;

import face_recognition.dto.response.AttendanceStatsResponse;
import face_recognition.dto.response.PagedResponse;
import face_recognition.dto.request.SessionRequest;
import face_recognition.dto.response.SessionResponse;
import face_recognition.model.User;
import face_recognition.repository.UserRepository;
import face_recognition.service.SessionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/sessions")
@RequiredArgsConstructor
public class SessionController {

    private final SessionService sessionService;
    private final UserRepository userRepository;

    @PutMapping("/close-expired")
    public ResponseEntity<?> closeExpired() {
        try {
            int closed = sessionService.closeExpiredSessions();
            return ResponseEntity.ok(Map.of("closed", closed));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }


    @PostMapping("/admin/backfill-absent")
    public ResponseEntity<?> backfillAbsent() {
        int processed = sessionService.backfillAbsentForClosedSessions();
        return ResponseEntity.ok(Map.of("processed", processed));
    }


    @GetMapping("/stats/{userId}")
    public ResponseEntity<AttendanceStatsResponse> getAttendanceStats(@PathVariable Long userId) {
        return ResponseEntity.ok(sessionService.getAttendanceStats(userId));
    }

    @GetMapping("/stats/me")
    public ResponseEntity<AttendanceStatsResponse> getMyAttendanceStats(Authentication auth) {
        User user = userRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy user!"));
        return ResponseEntity.ok(sessionService.getAttendanceStats(user.getId()));
    }

    @GetMapping("/active/me")
    public ResponseEntity<?> getMyActive(Authentication authentication) {
        try { return ResponseEntity.ok(sessionService.getMyActiveSessions(authentication.getName())); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @GetMapping("/active")
    public ResponseEntity<?> getActive(@RequestParam Long classRoomId) {
        try { return ResponseEntity.ok(sessionService.getActiveSessions(classRoomId)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @GetMapping
    public ResponseEntity<PagedResponse<SessionResponse>> getAll(
            @RequestParam(defaultValue = "")  String search,
            @RequestParam(defaultValue = "")  String status,
            @RequestParam(required = false)   Long   classId,
            @RequestParam(defaultValue = "0") int    page,
            @RequestParam(defaultValue = "8") int    size) {
        return ResponseEntity.ok(sessionService.getAll(search, status, classId, page, size));
    }

    @GetMapping("/{id}/roster")
    public ResponseEntity<?> getRoster(
            @PathVariable Long id,
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "ALL") String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size) {
        try { return ResponseEntity.ok(sessionService.getSessionRoster(id, search, status, page, size)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable Long id) {
        try { return ResponseEntity.ok(sessionService.getById(id)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody SessionRequest body, Authentication auth) {
        try { return ResponseEntity.ok(sessionService.create(body, auth)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody SessionRequest body) {
        try { return ResponseEntity.ok(sessionService.update(id, body)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @PutMapping("/{id}/open")
    public ResponseEntity<?> open(@PathVariable Long id) {
        try { return ResponseEntity.ok(sessionService.open(id)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @PutMapping("/{id}/close")
    public ResponseEntity<?> close(@PathVariable Long id) {
        try { return ResponseEntity.ok(sessionService.close(id)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        try { sessionService.delete(id); return ResponseEntity.ok(Map.of("message", "Xóa thành công!")); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }
}
