package face_recognition.controller;

import face_recognition.dto.FaceResultDTO;
import face_recognition.dto.FrameDTO;
import face_recognition.model.Subject;
import face_recognition.model.User;
import face_recognition.repository.AttendanceSessionRepository;
import face_recognition.repository.ClassEnrollmentRepository;
import face_recognition.service.AttendanceService;
import face_recognition.service.AttendanceConsensusService;
import face_recognition.service.PythonFaceService;
import face_recognition.service.SubjectService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FaceWebSocketRecognitionSecurityTest {

    @Mock PythonFaceService pythonFaceService;
    @Mock SubjectService subjectService;
    @Mock AttendanceService attendanceService;
    @Mock AttendanceSessionRepository sessionRepository;
    @Mock ClassEnrollmentRepository enrollmentRepository;
    @Mock AttendanceConsensusService consensusService;

    private FaceWebSocketController controller;

    @BeforeEach
    void setUp() {
        controller = new FaceWebSocketController(
                pythonFaceService, subjectService, attendanceService, sessionRepository, enrollmentRepository, consensusService
        );
    }

    @Test
    void ambiguousRecognitionNeverMarksAttendance() {
        when(pythonFaceService.recognize("image")).thenReturn(Map.of(
                "recognized", false,
                "code", "FACE_AMBIGUOUS",
                "message", "Không thể xác nhận chính xác khuôn mặt. Vui lòng thử lại."
        ));
        FrameDTO frame = new FrameDTO();
        frame.setImage("image");
        frame.setUsername("studentA");

        FaceResultDTO result = controller.processFrame(frame, () -> "studentA");

        assertFalse(result.isRecognized());
        assertEquals("Không thể xác nhận chính xác khuôn mặt. Vui lòng thử lại.", result.getMessage());
        verifyNoInteractions(attendanceService);
        verifyNoInteractions(subjectService);
    }

    @Test
    void recognizedDifferentAccountNeverMarksAttendance() {
        when(pythonFaceService.recognize("image")).thenReturn(Map.of(
                "recognized", true,
                "subjectLabel", 8,
                "confidence", 75.0,
                "faceX", 1, "faceY", 2, "faceW", 3, "faceH", 4
        ));
        Subject subjectB = Subject.builder()
                .id(8L)
                .faceLabel(8)
                .linkedUser(User.builder().username("studentB").build())
                .build();
        when(subjectService.getByFaceLabel(8)).thenReturn(subjectB);

        FrameDTO frame = new FrameDTO();
        frame.setImage("image");
        frame.setUsername("studentA");

        FaceResultDTO result = controller.processFrame(frame, () -> "studentA");

        assertFalse(result.isRecognized());
        assertEquals("Khuôn mặt không khớp với tài khoản đang đăng nhập!", result.getMessage());
        verifyNoInteractions(attendanceService);
        verifyNoInteractions(sessionRepository);
        verifyNoInteractions(enrollmentRepository);
    }


    @Test
    void smallFaceCannotMarkAttendance() {
        when(pythonFaceService.recognize("image")).thenThrow(
                new PythonFaceService.PythonFaceException("too small", "FACE_TOO_SMALL", Map.of())
        );
        FrameDTO frame = new FrameDTO();
        frame.setImage("image");

        FaceResultDTO result = controller.processFrame(frame, () -> "studentA");
        assertFalse(result.isRecognized());
        assertEquals("Khuôn mặt quá nhỏ hoặc không đầy đủ. Vui lòng lại gần camera.", result.getMessage());
        verifyNoInteractions(attendanceService);
    }

    @Test
    void multipleFacesCannotMarkAttendance() {
        when(pythonFaceService.recognize("image")).thenThrow(
                new PythonFaceService.PythonFaceException("many faces", "FACE_MULTIPLE_FACES", Map.of())
        );
        FrameDTO frame = new FrameDTO();
        frame.setImage("image");

        FaceResultDTO result = controller.processFrame(frame, () -> "studentA");
        assertFalse(result.isRecognized());
        assertEquals("Chỉ được có một khuôn mặt trong khung hình.", result.getMessage());
        verifyNoInteractions(attendanceService);
    }


    @Test
    void missingSessionCannotProcessAttendance() {
        FrameDTO frame = new FrameDTO(); frame.setImage("image"); frame.setUsername("studentB");
        FaceResultDTO result = controller.processFrame(frame, null);
        assertFalse(result.isRecognized());
        verifyNoInteractions(pythonFaceService, attendanceService);
    }
    @Test
    void forgedUsernameIsRejectedEvenIfFaceMatchesIt() {
        when(pythonFaceService.recognize("image")).thenReturn(Map.of("recognized",true,"subjectLabel",8,"confidence",75.0));
        when(subjectService.getByFaceLabel(8)).thenReturn(Subject.builder().id(8L).faceLabel(8)
                .linkedUser(User.builder().username("studentB").build()).build());
        FrameDTO frame = new FrameDTO();frame.setImage("image");frame.setUsername("studentB");
        assertFalse(controller.processFrame(frame, () -> "studentA").isRecognized());
        verifyNoInteractions(attendanceService);
    }

}
