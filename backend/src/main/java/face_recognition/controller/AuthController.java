package face_recognition.controller;

import face_recognition.config.ApiErrorSanitizer;

import face_recognition.dto.*;
import face_recognition.dto.request.RegisterRequest;
import face_recognition.dto.request.RegisterTeacherRequest;
import face_recognition.dto.response.AuthResponse;
import face_recognition.dto.response.UserProfileResponse;
import face_recognition.service.AuthService;
import face_recognition.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final UserService userService;

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody AuthRequest request) {
        try {
            AuthResponse response = authService.login(request);
            return ResponseEntity.ok(response);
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
    public ResponseEntity<?> getProfile(Principal principal) {
        try {
            UserProfileResponse profile = authService.getProfile(principal.getName());
            return ResponseEntity.ok(profile);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }
}
