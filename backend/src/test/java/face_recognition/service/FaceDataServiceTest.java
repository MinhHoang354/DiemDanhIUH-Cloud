package face_recognition.service;

import face_recognition.model.EnrollmentStatus;
import face_recognition.model.Subject;
import face_recognition.model.User;
import face_recognition.repository.ClassEnrollmentRepository;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Map;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FaceDataServiceTest {
    private final PythonFaceService python = mock(PythonFaceService.class);
    private final SubjectService subjects = mock(SubjectService.class);
    private final FaceAuthorizationService authorization = mock(FaceAuthorizationService.class);
    private final FaceDuplicateAlertService alerts = mock(FaceDuplicateAlertService.class);
    private final TransactionTemplate transactions = transactionTemplate();
    private final TeacherScopeService scopeService = mock(TeacherScopeService.class);
    private final ClassEnrollmentRepository enrollmentRepository = mock(ClassEnrollmentRepository.class);
    private final FaceDataService service = new FaceDataService(
            python, subjects, authorization, alerts, transactions, scopeService, enrollmentRepository);

    @SuppressWarnings("unchecked")
    private static TransactionTemplate transactionTemplate() {
        TransactionTemplate template = mock(TransactionTemplate.class);
        doAnswer(invocation -> {
            Consumer<TransactionStatus> action = invocation.getArgument(0);
            action.accept(mock(TransactionStatus.class));
            return null;
        }).when(template).executeWithoutResult(any());
        return template;
    }

    @Test
    void deleteSoftDeletesDatabaseAndTriggersAsyncFaceCleanup() {
        Subject subject = Subject.builder().id(4L).faceLabel(12).isTrained(true).build();
        when(subjects.findById(4L)).thenReturn(subject);

        String message = service.deleteSubject(4L);

        assertEquals("Đã xóa sinh viên thành công!", message);
        InOrder order = inOrder(alerts, subjects);
        order.verify(alerts).releaseByOwner(4L);
        order.verify(subjects).deleteAfterFaceRemoval(4L);
        verify(python, timeout(1000)).deleteSubjectFacesBestEffort(12);
    }

    @Test
    void lecturerDeletingSelfRegisteredStudentUnlinksFromOwnClassesOnly() {
        User lecturer = User.builder().id(23L).username("Bien230604").role(User.Role.ADMIN).build();
        User studentUser = User.builder().id(22L).username("MinhHoang171204").role(User.Role.USER).build();
        Subject subject = Subject.builder().id(16L).faceLabel(16).linkedUser(studentUser).isTrained(false).build();
        when(subjects.findById(16L)).thenReturn(subject);
        when(scopeService.currentUserOrNull(null)).thenReturn(lecturer);
        when(scopeService.isLecturer(lecturer)).thenReturn(true);
        when(enrollmentRepository.markActiveAsLeftForSubjectAndOwner(
                eq(16L), eq(23L), eq(EnrollmentStatus.ACTIVE), eq(EnrollmentStatus.LEFT), any()))
                .thenReturn(1);

        String message = service.deleteSubject(16L);

        assertEquals("Đã xóa sinh viên khỏi các lớp học của bạn.", message);
        verify(subjects, never()).deleteAfterFaceRemoval(anyLong());
        verifyNoInteractions(python);
    }

    @Test
    void untrainedAdminFaceDataDegradesGracefullyWhenFaceServiceOffline() {
        Subject subject = Subject.builder().id(16L).faceLabel(16).isTrained(false).build();
        when(subjects.findById(16L)).thenReturn(subject);
        when(python.countSubjectFaces(16)).thenThrow(new RuntimeException("sleeping"));
        when(alerts.getForAdmin(16L)).thenReturn(java.util.List.of());

        var result = service.getAdminFaceData(16L);

        assertEquals(16L, result.subjectId());
        assertEquals(0, result.imageCount());
        assertEquals(false, result.isTrained());
    }

    @Test
    void faceTooSmallIsRecoverableBadRequest() {
        Subject subject = Subject.builder().id(4L).faceLabel(12).build();
        when(authorization.requireAccessibleSubject(4L, null)).thenReturn(subject);
        doThrow(new PythonFaceService.PythonFaceException(
                "Khuôn mặt quá nhỏ",
                "FACE_TOO_SMALL",
                Map.of("code", "FACE_TOO_SMALL")
        )).when(python).collectFace("image", 12);

        FaceOperationException error = assertThrows(
                FaceOperationException.class,
                () -> service.collect(4L, "image", null)
        );
        assertEquals("FACE_TOO_SMALL", error.getCode());
        assertEquals(org.springframework.http.HttpStatus.BAD_REQUEST, error.getStatus());
        verifyNoInteractions(alerts);
    }

    @Test
    void unexpectedPythonErrorStillReportedAsServiceUnavailable() {
        Subject subject = Subject.builder().id(4L).faceLabel(12).build();
        when(authorization.requireAccessibleSubject(4L, null)).thenReturn(subject);
        doThrow(new PythonFaceService.PythonFaceException(
                "unknown",
                "UNKNOWN_PYTHON_ERROR",
                Map.of("code", "UNKNOWN_PYTHON_ERROR")
        )).when(python).collectFace("image", 12);

        FaceOperationException error = assertThrows(
                FaceOperationException.class,
                () -> service.collect(4L, "image", null)
        );
        assertEquals("FACE_SERVICE_UNAVAILABLE", error.getCode());
        assertEquals(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, error.getStatus());
    }

    @Test
    void faceNotFoundIsNotReportedAsServiceUnavailable() {
        Subject subject = Subject.builder().id(4L).faceLabel(12).build();
        when(authorization.requireAccessibleSubject(4L, null)).thenReturn(subject);
        doThrow(new PythonFaceService.PythonFaceException(
                "Không tìm thấy khuôn mặt!",
                "FACE_NOT_FOUND",
                Map.of("code", "FACE_NOT_FOUND", "message", "Không tìm thấy khuôn mặt!")
        )).when(python).collectFace("image", 12);

        FaceOperationException error = assertThrows(
                FaceOperationException.class,
                () -> service.collect(4L, "image", null)
        );

        assertEquals("FACE_NOT_FOUND", error.getCode());
        assertEquals(org.springframework.http.HttpStatus.BAD_REQUEST, error.getStatus());
    }

    @Test
    void collectBatchDelegatesToPythonAndReturnsProgress() {
        Subject subject = Subject.builder().id(4L).faceLabel(12).build();
        when(authorization.requireAccessibleSubject(4L, null)).thenReturn(subject);
        when(python.collectFaceBatch(java.util.List.of("img1", "img2"), 12))
                .thenReturn(new PythonFaceService.FaceCheckResult(
                        "CLEAR", null, null, 0, 20, "Đã thu thập 20/50 ảnh.", Map.of("accepted", 2)));

        var res = service.collectBatch(4L, java.util.List.of("img1", "img2"), null);

        assertTrue(res.success());
        assertEquals(20, res.imageCount());
        verify(python).collectFaceBatch(java.util.List.of("img1", "img2"), 12);
    }
}
