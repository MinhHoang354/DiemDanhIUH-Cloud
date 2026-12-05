package face_recognition.controller;

import face_recognition.config.ApiErrorSanitizer;

import face_recognition.dto.notification.*;
import face_recognition.dto.response.WarnedNotificationSendResponse;
import face_recognition.model.AutoNotificationConfig;
import face_recognition.service.NotificationAdminService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/notifications")
@RequiredArgsConstructor
public class NotificationAdminController {

    private final NotificationAdminService notificationAdminService;


    @PostMapping("/warned-students/send")
    public WarnedNotificationSendResponse sendWarningToWarnedStudents(Authentication authentication) {
        String createdBy = authentication != null ? authentication.getName() : "ADMIN";
        return notificationAdminService.sendWarningToWarnedStudents(createdBy);
    }

    @PatchMapping("/{id}/status")
    public org.springframework.http.ResponseEntity<?> updateStatus(@PathVariable Long id,
                                                                   @RequestBody UpdateNotificationStatusRequest req) {
        try {
            return org.springframework.http.ResponseEntity.ok(notificationAdminService.updateStatus(id, req.getIsActive()));
        } catch (Exception e) {
            return org.springframework.http.ResponseEntity.badRequest().body(java.util.Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @GetMapping
    public Page<NotificationAdminResponse> getAll(
            @RequestParam(required = false) String search,
            @RequestParam(required = false, defaultValue = "all") String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "8") int size) {
        return notificationAdminService.getNotifications(search, status, page, size);
    }

    @PostMapping
    public org.springframework.http.ResponseEntity<?> create(@RequestBody CreateNotificationRequest req,
                                                             Authentication authentication) {
        try {
            String createdBy = authentication != null ? authentication.getName() : "ADMIN";
            return org.springframework.http.ResponseEntity.ok(notificationAdminService.createAndSend(req, createdBy));
        } catch (Exception e) {
            return org.springframework.http.ResponseEntity.badRequest().body(java.util.Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @DeleteMapping("/{id}")
    public org.springframework.http.ResponseEntity<?> delete(@PathVariable Long id) {
        try {
            notificationAdminService.deleteNotification(id);
            return org.springframework.http.ResponseEntity.ok(java.util.Map.of("message", "Đã xóa thông báo."));
        } catch (Exception e) {
            return org.springframework.http.ResponseEntity.badRequest().body(java.util.Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @GetMapping("/warned-students")
    public java.util.List<WarnedStudentResponse> getWarnedStudents() {
        return notificationAdminService.getWarnedStudents();
    }

    @GetMapping("/auto-config")
    public AutoNotificationConfig getConfig() {
        return notificationAdminService.getOrCreateConfig();
    }

    @PutMapping("/auto-config")
    public AutoNotificationConfig updateConfig(@RequestBody AutoNotificationConfigRequest req) {
        return notificationAdminService.updateConfig(req);
    }
}
