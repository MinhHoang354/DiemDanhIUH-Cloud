package face_recognition.service;

import face_recognition.model.Subject;
import face_recognition.model.User;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FaceAuthorizationServiceTest {
    @Test
    void userCannotAccessAnotherLinkedSubject() {
        SubjectService subjectService = mock(SubjectService.class);
        Subject subject = Subject.builder()
                .id(2L)
                .linkedUser(User.builder().username("owner").build())
                .build();
        when(subjectService.findById(2L)).thenReturn(subject);
        FaceAuthorizationService service = new FaceAuthorizationService(subjectService);
        var authentication = new UsernamePasswordAuthenticationToken(
                "other", null, List.of(new SimpleGrantedAuthority("ROLE_USER")));

        FaceOperationException error = assertThrows(
                FaceOperationException.class,
                () -> service.requireAccessibleSubject(2L, authentication));

        assertEquals("FORBIDDEN_SUBJECT", error.getCode());
    }

    @Test
    void adminCanAccessAnySubject() {
        SubjectService subjectService = mock(SubjectService.class);
        Subject subject = Subject.builder().id(2L).build();
        when(subjectService.findById(2L)).thenReturn(subject);
        FaceAuthorizationService service = new FaceAuthorizationService(subjectService);
        var authentication = new UsernamePasswordAuthenticationToken(
                "admin", null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));

        assertSame(subject, service.requireAccessibleSubject(2L, authentication));
    }
}

