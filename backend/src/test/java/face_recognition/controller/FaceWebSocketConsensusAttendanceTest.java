package face_recognition.controller;

import face_recognition.dto.FaceResultDTO;
import face_recognition.dto.FrameDTO;
import face_recognition.model.*;
import face_recognition.repository.*;
import face_recognition.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FaceWebSocketConsensusAttendanceTest {
    @Mock PythonFaceService python;
    @Mock SubjectService subjects;
    @Mock AttendanceService attendance;
    @Mock AttendanceSessionRepository sessions;
    @Mock ClassEnrollmentRepository enrollments;

    private FaceWebSocketController controller;

    @BeforeEach void init() {
        controller=new FaceWebSocketController(python, subjects, attendance, sessions,
                enrollments, new AttendanceConsensusService());
    }

    @Test
    void onlyThirdConsistentFrameCanWriteAttendance() throws Exception {
        ClassRoom room=ClassRoom.builder().id(11L).name("Lớp kiểm thử").build();
        AttendanceSession session=AttendanceSession.builder().id(20L).name("Buổi kiểm thử")
                .status(AttendanceSession.SessionStatus.OPEN).classRoom(room).build();
        Subject subject=Subject.builder().id(7L).faceLabel(7).fullName("Sinh viên mẫu")
                .studentCode("SV001").linkedUser(User.builder().username("studentA").build()).build();
        when(python.recognize(anyString())).thenReturn(Map.of(
                "recognized",true,"subjectLabel",7,"distance",0.12,"confidence",88.0,
                "faceX",2,"faceY",3,"faceW",100,"faceH",100));
        when(subjects.getByFaceLabel(7)).thenReturn(subject);
        when(enrollments.findBySubject_IdAndStatus(7L, EnrollmentStatus.ACTIVE))
                .thenReturn(List.of(ClassEnrollment.builder().classRoom(room).build()));
        when(sessions.findByStatus(AttendanceSession.SessionStatus.OPEN)).thenReturn(List.of(session));
        when(sessions.findById(20L)).thenReturn(Optional.of(session));

        var first=controller.processFrame(frame("photo1"),()->"studentA");
        assertFalse(first.isRecognized());
        assertEquals(1,first.getVerificationProgress());
        verifyNoInteractions(attendance);

        Thread.sleep(380);
        var second=controller.processFrame(frame("photo2"),()->"studentA");
        assertFalse(second.isRecognized());
        assertEquals(2,second.getVerificationProgress());
        verifyNoInteractions(attendance);

        Thread.sleep(380);
        var third=controller.processFrame(frame("photo3"),()->"studentA");
        assertTrue(third.isRecognized());
        assertEquals("Điểm danh thành công!",third.getMessage());
        verify(attendance,times(1)).markPresent(eq(20L),eq(7L),eq(88.0));
    }

    private FrameDTO frame(String value) {
        var frame=new FrameDTO();
        frame.setImage(value);
        frame.setSessionId(20L);
        return frame;
    }
}
