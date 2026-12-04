package face_recognition.service;

import face_recognition.model.Subject;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class FaceAuthorizationService {
    private final SubjectService subjectService;

    public Subject requireAccessibleSubject(Long subjectId, Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new FaceOperationException("UNAUTHORIZED", "Vui lòng đăng nhập.", HttpStatus.UNAUTHORIZED);
        }

        Subject subject = subjectService.findById(subjectId);
        if (isAdmin(authentication)) {
            return subject;
        }

        if (subject.getLinkedUser() == null
                || !authentication.getName().equals(subject.getLinkedUser().getUsername())) {
            throw new FaceOperationException(
                    "FORBIDDEN_SUBJECT",
                    "Bạn không có quyền thao tác dữ liệu khuôn mặt này.",
                    HttpStatus.FORBIDDEN
            );
        }
        return subject;
    }

    public boolean isAdmin(Authentication authentication) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
    }
}

