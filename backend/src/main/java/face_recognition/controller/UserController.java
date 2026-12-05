package face_recognition.controller;

import face_recognition.config.ApiErrorSanitizer;

import face_recognition.dto.request.ChangeEmailRequest;
import face_recognition.dto.request.ChangePasswordRequest;
import face_recognition.dto.request.ChangeUsernameRequest;
import face_recognition.dto.request.RegisterRequest;
import face_recognition.dto.request.RegisterTeacherRequest;
import face_recognition.dto.request.AdminResetPasswordRequest;
import face_recognition.dto.response.PagedResponse;
import face_recognition.dto.response.UserResponse;
import face_recognition.model.Subject;
import face_recognition.model.User;
import face_recognition.repository.SubjectRepository;
import face_recognition.repository.UserRepository;
import face_recognition.service.SubjectService;
import face_recognition.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.Map;


@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final SubjectService subjectService;
    private final SubjectRepository subjectRepository;
    private final UserRepository userRepository;


    @PutMapping("/change-email")
    public ResponseEntity<?> changeEmail(Authentication authentication,
                                         @RequestBody ChangeEmailRequest body) {
        try {
            UserResponse res = userService.changeEmail(authentication.getName(), body.getNewEmail());
            return ResponseEntity.ok(res);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @GetMapping("/me/info")
    public ResponseEntity<?> getMyAccountInfo(Authentication authentication) {
        try {
            User user = userRepository.findByUsername(authentication.getName())
                    .orElseThrow(() -> new RuntimeException("User không tồn tại!"));
            return ResponseEntity.ok(userService.toDTO(user));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PutMapping("/change-password")
    public ResponseEntity<?> changePassword(Authentication authentication,
                                            @RequestBody ChangePasswordRequest  body) {
        try {
            userService.changePassword(authentication.getName(), body);
            return ResponseEntity.ok(Map.of("message", "Đổi mật khẩu thành công!"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }
    @PutMapping("/change-username")
    public ResponseEntity<?> changeUsername(Authentication authentication,
                                            @RequestBody ChangeUsernameRequest body) {
        try {
            UserResponse res = userService.changeUsername(authentication.getName(), body.getNewUsername());
            return ResponseEntity.ok(res);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }
    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegisterRequest body) {
        try { return ResponseEntity.ok(userService.register(body)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @PostMapping("/register-teacher")
    public ResponseEntity<?> registerTeacher(@RequestBody RegisterTeacherRequest body) {
        try { return ResponseEntity.ok(userService.registerTeacher(body)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @GetMapping("/me")
    public ResponseEntity<?> getMySubject(Authentication authentication) {
        try {
            String username = authentication.getName();
            Subject subject = subjectRepository.findByLinkedUserId(
                    userRepository.findByUsername(username)
                            .orElseThrow(() -> new RuntimeException("User không tồn tại!"))
                            .getId()
            ).orElseThrow(() -> new RuntimeException("Tài khoản chưa liên kết với sinh viên!"));
            return ResponseEntity.ok(subjectService.toDTO(subject));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @GetMapping
    public ResponseEntity<PagedResponse<UserResponse>> getAll(
            @RequestParam(defaultValue = "")  String search,
            @RequestParam(defaultValue = "0") int    page,
            @RequestParam(defaultValue = "6") int    size) {
        return ResponseEntity.ok(userService.getAll(search, page, size));
    }

    @PutMapping("/{id}/lock")
    public ResponseEntity<?> lock(@PathVariable Long id) {
        try {
            userService.lockUser(id);
            return ResponseEntity.ok(Map.of("message", "Đã khóa tài khoản!"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PutMapping("/{id}/unlock")
    public ResponseEntity<?> unlock(@PathVariable Long id) {
        try {
            userService.unlockUser(id);
            return ResponseEntity.ok(Map.of("message", "Đã mở khóa!"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PutMapping("/{id}/reset-password")
    public ResponseEntity<?> resetPassword(@PathVariable Long id, @RequestBody AdminResetPasswordRequest body) {
        try { userService.adminResetPassword(id, body); return ResponseEntity.ok(Map.of("message", "Đặt lại mật khẩu thành công!")); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        try {
            String message = userService.delete(id);
            return ResponseEntity.ok(Map.of("message", message));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }
}
