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
        TeacherScopeService scopeService = mock(TeacherScopeService.class);
        Subject subject = Subject.builder()
                .id(2L)
                .linkedUser(User.builder().username("owner").build())
                .build();
        when(subjectService.findById(2L)).thenReturn(subject);
        FaceAuthorizationService service = new FaceAuthorizationService(subjectService, scopeService);
        var authentication = new UsernamePasswordAuthenticationToken(
                "other", null, List.of(new SimpleGrantedAuthority("ROLE_USER")));

        FaceOperationException error = assertThrows(
                FaceOperationException.class,
                () -> service.requireAccessibleSubject(2L, authentication));

        assertEquals("FORBIDDEN_SUBJECT", error.getCode());
    }

    @Test
    void systemAdminCanAccessAnySubject() {
        SubjectService subjectService = mock(SubjectService.class);
        TeacherScopeService scopeService = mock(TeacherScopeService.class);
        Subject subject = Subject.builder().id(2L).build();
        when(subjectService.findById(2L)).thenReturn(subject);
        User rootAdmin = User.builder().id(1L).username("admin").role(User.Role.ADMIN).build();
        when(scopeService.currentUserOrNull(any())).thenReturn(rootAdmin);
        when(scopeService.isLecturer(rootAdmin)).thenReturn(false);

        FaceAuthorizationService service = new FaceAuthorizationService(subjectService, scopeService);
        var authentication = new UsernamePasswordAuthenticationToken(
                "admin", null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));

        assertSame(subject, service.requireAccessibleSubject(2L, authentication));
    }

    @Test
    void lecturerCannotAccessUnrelatedStudentSubject() {
        SubjectService subjectService = mock(SubjectService.class);
        TeacherScopeService scopeService = mock(TeacherScopeService.class);
        Subject subject = Subject.builder().id(16L).build();
        when(subjectService.findById(16L)).thenReturn(subject);
        User lecturer = User.builder().id(23L).username("Bien230604").role(User.Role.ADMIN).build();
        when(scopeService.currentUserOrNull(any())).thenReturn(lecturer);
        when(scopeService.isLecturer(lecturer)).thenReturn(true);
        when(scopeService.canManageSubject(subject, lecturer)).thenReturn(false);

        FaceAuthorizationService service = new FaceAuthorizationService(subjectService, scopeService);
        var authentication = new UsernamePasswordAuthenticationToken(
                "Bien230604", null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));

        FaceOperationException error = assertThrows(
                FaceOperationException.class,
                () -> service.requireAccessibleSubject(16L, authentication));

        assertEquals("FORBIDDEN_SUBJECT", error.getCode());
    }
}
