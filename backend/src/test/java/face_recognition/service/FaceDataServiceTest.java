package face_recognition.service;

import face_recognition.model.Subject;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Map;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class FaceDataServiceTest {
    private final PythonFaceService python = mock(PythonFaceService.class);
    private final SubjectService subjects = mock(SubjectService.class);
    private final FaceAuthorizationService authorization = mock(FaceAuthorizationService.class);
    private final FaceDuplicateAlertService alerts = mock(FaceDuplicateAlertService.class);
    private final TransactionTemplate transactions = transactionTemplate();
    private final FaceDataService service = new FaceDataService(
            python, subjects, authorization, alerts, transactions);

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
    void deleteRemovesPythonDataBeforeSoftDeletingSubject() {
        Subject subject = Subject.builder().id(4L).faceLabel(12).build();
        when(subjects.findById(4L)).thenReturn(subject);

        service.deleteSubject(4L);

        InOrder order = inOrder(python, alerts, subjects);
        order.verify(python).deleteSubjectFaces(12);
        order.verify(alerts).releaseByOwner(4L);
        order.verify(subjects).deleteAfterFaceRemoval(4L);
    }

    @Test
    void pythonFailureLeavesDatabaseUntouched() {
        Subject subject = Subject.builder().id(4L).faceLabel(12).build();
        when(subjects.findById(4L)).thenReturn(subject);
        doThrow(new RuntimeException("offline")).when(python).deleteSubjectFaces(12);

        assertThrows(FaceOperationException.class, () -> service.deleteSubject(4L));

        verify(subjects, never()).deleteAfterFaceRemoval(anyLong());
        verify(alerts, never()).releaseByOwner(anyLong());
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
}
