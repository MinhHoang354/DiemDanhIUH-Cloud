package face_recognition.controller;

import face_recognition.config.ApiErrorSanitizer;

import face_recognition.dto.request.SubjectRequest;
import face_recognition.dto.request.SubjectProfileRequest;
import face_recognition.dto.response.PagedResponse;
import face_recognition.dto.response.SubjectResponse;
import face_recognition.model.Subject;
import face_recognition.model.User;
import face_recognition.repository.SubjectRepository;
import face_recognition.repository.UserRepository;
import face_recognition.service.SubjectService;
import face_recognition.service.FaceDataService;
import face_recognition.service.FaceAuthorizationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;
import java.util.HashMap;

@RestController
@RequestMapping("/api/subjects")
@RequiredArgsConstructor
public class SubjectController {

    private final SubjectService subjectService;
    private final UserRepository userRepository;
    private final SubjectRepository subjectRepository;
    private final FaceDataService faceDataService;
    private final FaceAuthorizationService faceAuthorizationService;


    @GetMapping("/me/avatar")
    public ResponseEntity<?> getMyAvatar(Authentication authentication) {
        try {
            String avatarUrl = subjectService.getMyAvatarUrl(authentication.getName());
            Map<String, Object> avatarBody = new HashMap<>();
            avatarBody.put("avatarUrl", avatarUrl);
            return ResponseEntity.ok(avatarBody);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PostMapping("/{id}/avatar")
    public ResponseEntity<?> uploadAvatar(@PathVariable Long id,
                                          @RequestParam("file") MultipartFile file,
                                          Authentication authentication) {
        faceAuthorizationService.requireAccessibleSubject(id, authentication);
        try {
            return ResponseEntity.ok(subjectService.uploadAvatar(id, file));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @DeleteMapping("/{id}/avatar")
    public ResponseEntity<?> deleteAvatar(@PathVariable Long id, Authentication authentication) {
        faceAuthorizationService.requireAccessibleSubject(id, authentication);
        try {
            subjectService.deleteAvatar(id);
            return ResponseEntity.ok(Map.of("message", "Đã xóa ảnh đại diện!"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PutMapping("/me")
    public ResponseEntity<?> updateMySubjectDisabled(@RequestBody SubjectProfileRequest body, Authentication authentication) {
        try {
            return ResponseEntity.ok(subjectService.updateOwnProfile(authentication.getName(), body));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @GetMapping("/me")
    public ResponseEntity<?> getMySubject(Authentication authentication) {
        try {
            String username = authentication.getName();
            User user = userRepository.findByUsername(username)
                    .orElseThrow(() -> new RuntimeException("User không tồn tại!"));
            Subject subject = subjectRepository.findByLinkedUserId(user.getId())
                    .orElseThrow(() -> new RuntimeException("Tài khoản chưa liên kết sinh viên!"));
            return ResponseEntity.ok(subjectService.toDTO(subject));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }


    @GetMapping
    public ResponseEntity<PagedResponse<SubjectResponse>> getAll(
            @RequestParam(defaultValue = "")  String  search,
            @RequestParam(required = false)   Long    classId,
            @RequestParam(required = false)   Boolean trained,
            @RequestParam(defaultValue = "0") int     page,
            @RequestParam(defaultValue = "10") int    size) {
        return ResponseEntity.ok(subjectService.getAll(search, classId, trained, page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(subjectService.getById(id));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody SubjectRequest body) {
        try {
            return ResponseEntity.ok(subjectService.create(body));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody SubjectRequest body) {
        try {
            return ResponseEntity.ok(subjectService.update(id, body));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id, Authentication authentication) {
        try {
            String message = faceDataService.deleteSubject(id, authentication);
            return ResponseEntity.ok(Map.of("message", message));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }
}
