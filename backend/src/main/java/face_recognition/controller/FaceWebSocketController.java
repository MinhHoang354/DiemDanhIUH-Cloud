package face_recognition.controller;

import face_recognition.dto.FaceResultDTO;
import face_recognition.dto.FrameDTO;
import face_recognition.model.*;
import face_recognition.repository.AttendanceSessionRepository;
import face_recognition.repository.ClassEnrollmentRepository;
import face_recognition.repository.UserRepository;
import face_recognition.service.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

@Controller
@Slf4j
public class FaceWebSocketController {
    private final PythonFaceService pythonFaceService;
    private final SubjectService subjectService;
    private final AttendanceService attendanceService;
    private final AttendanceSessionRepository sessionRepository;
    private final ClassEnrollmentRepository enrollmentRepository;
    private final AttendanceConsensusService consensusService;
    private final TeacherScopeService scopeService;
    private final UserRepository userRepository;

    @Autowired
    public FaceWebSocketController(
            PythonFaceService pythonFaceService,
            SubjectService subjectService,
            AttendanceService attendanceService,
            AttendanceSessionRepository sessionRepository,
            ClassEnrollmentRepository enrollmentRepository,
            AttendanceConsensusService consensusService,
            TeacherScopeService scopeService,
            UserRepository userRepository
    ) {
        this.pythonFaceService = pythonFaceService;
        this.subjectService = subjectService;
        this.attendanceService = attendanceService;
        this.sessionRepository = sessionRepository;
        this.enrollmentRepository = enrollmentRepository;
        this.consensusService = consensusService;
        this.scopeService = scopeService;
        this.userRepository = userRepository;
    }

    // Backwards-compatible constructor for unit tests
    public FaceWebSocketController(
            PythonFaceService pythonFaceService,
            SubjectService subjectService,
            AttendanceService attendanceService,
            AttendanceSessionRepository sessionRepository,
            ClassEnrollmentRepository enrollmentRepository,
            AttendanceConsensusService consensusService
    ) {
        this(pythonFaceService, subjectService, attendanceService, sessionRepository,
                enrollmentRepository, consensusService, null, null);
    }

    @MessageExceptionHandler
    @SendToUser(value = "/queue/face/scan-result", broadcast = false)
    public FaceResultDTO handleException(Exception e) {
        log.warn("Face websocket error", e);
        return FaceResultDTO.builder().recognized(false).message("Không thể xử lý khuôn mặt. Vui lòng thử lại.").build();
    }

    @MessageMapping("/face/scan")
    @SendToUser(value = "/queue/face/scan-result", broadcast = false)
    public FaceResultDTO scanOnly(FrameDTO frame, Principal principal) {
        try {
            Map result = pythonFaceService.recognize(frame.getImage());
            if (!Boolean.TRUE.equals(result.get("recognized"))) {
                return FaceResultDTO.builder().recognized(false).message((String) result.get("message")).build();
            }
            Integer label = result.get("subjectLabel") instanceof Number n ? n.intValue() : null;
            Subject subject = resolveRecognizedSubject(label);
            if (subject == null) {
                return FaceResultDTO.builder().recognized(false).message("Không nhận diện được khuôn mặt phù hợp.").build();
            }

            User caller = (principal != null && userRepository != null)
                    ? userRepository.findFirstByUsernameIgnoreCase(principal.getName()).orElse(null)
                    : null;

            String subjectUsername = subject.getLinkedUser() != null ? subject.getLinkedUser().getUsername() : null;
            if (caller != null && scopeService != null) {
                if (scopeService.isStudent(caller)) {
                    if (subjectUsername == null || !subjectUsername.equalsIgnoreCase(caller.getUsername())) {
                        return FaceResultDTO.builder()
                                .recognized(false)
                                .message("Khuôn mặt không khớp với tài khoản đang đăng nhập!")
                                .build();
                    }
                } else if (scopeService.isLecturer(caller)) {
                    if (!scopeService.canManageSubject(subject, caller)) {
                        return FaceResultDTO.builder()
                                .recognized(false)
                                .message("Sinh viên này chưa thuộc lớp học nào của bạn.")
                                .build();
                    }
                }
            }

            List<ClassEnrollment> enrollments = enrollmentRepository.findActiveWithClassRoomBySubjectId(subject.getId());
            if (caller != null && scopeService != null && scopeService.isLecturer(caller)) {
                Long ownerId = caller.getId();
                enrollments = enrollments.stream()
                        .filter(e -> e.getClassRoom() != null
                                && e.getClassRoom().getOwner() != null
                                && Objects.equals(e.getClassRoom().getOwner().getId(), ownerId))
                        .toList();
            }
            List<String> classNames = enrollments.stream()
                    .map(e -> e.getClassRoom().getName()).toList();

            return FaceResultDTO.builder().recognized(true).subjectId(subject.getId()).fullName(subject.getFullName())
                    .studentCode(subject.getStudentCode()).classNames(classNames).className(String.join(", ", classNames))
                    .dateOfBirth(subject.getDateOfBirth() != null ? subject.getDateOfBirth().toString() : null)
                    .phone(subject.getPhone()).email(subject.getEmail())
                    .confidence(((Number) result.get("confidence")).doubleValue())
                    .faceX((Integer) result.get("faceX")).faceY((Integer) result.get("faceY"))
                    .faceW((Integer) result.get("faceW")).faceH((Integer) result.get("faceH"))
                    .engineVersion(result.get("engineVersion") != null ? String.valueOf(result.get("engineVersion")) : null)
                    .latencyMs(asDouble(result.get("latencyMs")))
                    .livenessScore(asDouble(result.get("livenessScore")))
                    .lightingEnhanced(result.get("lightingEnhanced") instanceof Boolean b ? b : null)
                    .centroidDistance(asDouble(result.get("centroidDistance")))
                    .prototypeDistance(asDouble(result.get("prototypeDistance")))
                    .message("Đã phát hiện khuôn mặt")
                    .username(subjectUsername).build();
        } catch (PythonFaceService.PythonFaceException error) {
            return FaceResultDTO.builder().recognized(false).message(friendlyPythonMessage(error)).build();
        } catch (Exception e) {
            log.warn("Face scan error: {}", e.getMessage());
            return FaceResultDTO.builder().recognized(false).message("Không thể xử lý khuôn mặt. Vui lòng thử lại.").build();
        }
    }

    @MessageMapping("/face/stream")
    @SendToUser(value = "/queue/face/result", broadcast = false)
    public FaceResultDTO processFrame(FrameDTO frame, Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank())
            return FaceResultDTO.builder().recognized(false).message("Phiên đăng nhập không hợp lệ.").build();
        try {
            Map result = pythonFaceService.recognize(frame.getImage());
            if (!Boolean.TRUE.equals(result.get("recognized"))) {
                consensusService.clear(principal.getName());
                return FaceResultDTO.builder().recognized(false).message((String) result.get("message")).build();
            }
            Integer label = result.get("subjectLabel") instanceof Number n ? n.intValue() : null;
            Subject subject = resolveRecognizedSubject(label);
            if (subject == null) {
                consensusService.clear(principal.getName());
                return FaceResultDTO.builder().recognized(false).message("Không nhận diện được khuôn mặt phù hợp.").build();
            }
            String recognizedUsername = subject.getLinkedUser() != null ? subject.getLinkedUser().getUsername() : null;
            if (recognizedUsername == null || !recognizedUsername.equalsIgnoreCase(principal.getName())) {
                consensusService.clear(principal.getName());
                return FaceResultDTO.builder().recognized(false).message("Khuôn mặt không khớp với tài khoản đang đăng nhập!").build();
            }

            Set<Long> activeClassIds = enrollmentRepository.findBySubject_IdAndStatus(subject.getId(), EnrollmentStatus.ACTIVE).stream()
                    .map(e -> e.getClassRoom().getId()).collect(Collectors.toSet());
            List<AttendanceSession> eligible = sessionRepository.findByStatus(AttendanceSession.SessionStatus.OPEN).stream()
                    .filter(x -> x.getClassRoom() != null && activeClassIds.contains(x.getClassRoom().getId())).toList();
            AttendanceSession selected = null;
            if (frame.getSessionId() != null) {
                selected = sessionRepository.findById(frame.getSessionId()).orElse(null);
                if (selected == null || selected.getStatus() != AttendanceSession.SessionStatus.OPEN || selected.getClassRoom() == null || !activeClassIds.contains(selected.getClassRoom().getId()))
                    return FaceResultDTO.builder().recognized(false).message("Buổi điểm danh không thuộc lớp bạn đang tham gia.").build();
            } else if (eligible.size() == 1) selected = eligible.get(0);
            else if (eligible.size() > 1) return FaceResultDTO.builder().recognized(false).message("Có nhiều buổi điểm danh đang mở. Vui lòng chọn buổi điểm danh.").build();
            if (selected == null) return FaceResultDTO.builder().recognized(false).message("Không tìm thấy buổi điểm danh đang mở cho các lớp của bạn.").build();

            Number distance = (Number) result.get("distance");
            if (distance == null) {
                consensusService.clear(principal.getName());
                return FaceResultDTO.builder().recognized(false)
                        .message("Thiếu dữ liệu đối chiếu khuôn mặt, vui lòng thử lại.").build();
            }
            AttendanceConsensusService.Result decision = consensusService.accept(
                    principal.getName(), subject.getId(), selected.getId(),
                    frame.getImage(), distance.doubleValue());
            if (!decision.confirmed()) {
                String guidance = switch (decision.code()) {
                    case "PENDING" -> "Đang xác nhận khuôn mặt: " + decision.progress() + "/3 khung hình.";
                    case "REPLAY" -> "Khung hình trùng lặp, vui lòng di chuyển nhẹ khuôn mặt.";
                    case "TOO_FAST" -> "Vui lòng giữ khuôn mặt trong khung thêm một chút.";
                    case "UNSTABLE" -> "Kết quả so khớp chưa ổn định, vui lòng giữ khuôn mặt trong khung và thử lại.";
                    default -> "Chưa đủ bằng chứng nhận diện, vui lòng thử lại.";
                };
                return FaceResultDTO.builder().recognized(false).message(guidance)
                        .verificationProgress(decision.progress())
                        .verificationRequired(decision.required()).build();
            }
            double confidence = ((Number) result.get("confidence")).doubleValue();
            attendanceService.markPresent(selected.getId(), subject.getId(), confidence);
            return FaceResultDTO.builder().recognized(true).subjectId(subject.getId()).fullName(subject.getFullName())
                    .studentCode(subject.getStudentCode()).className(selected.getClassRoom().getName()).sessionName(selected.getName())
                    .confidence(confidence).faceX((Integer) result.get("faceX")).faceY((Integer) result.get("faceY"))
                    .faceW((Integer) result.get("faceW")).faceH((Integer) result.get("faceH"))
                    .engineVersion(result.get("engineVersion") != null ? String.valueOf(result.get("engineVersion")) : null)
                    .latencyMs(asDouble(result.get("latencyMs")))
                    .livenessScore(asDouble(result.get("livenessScore")))
                    .lightingEnhanced(result.get("lightingEnhanced") instanceof Boolean b ? b : null)
                    .centroidDistance(asDouble(result.get("centroidDistance")))
                    .prototypeDistance(asDouble(result.get("prototypeDistance")))
                    .checkedAt(LocalDateTime.now().format(DateTimeFormatter.ofPattern("HH:mm:ss dd/MM/yyyy")))
                    .message("Điểm danh thành công!").username(recognizedUsername).build();
        } catch (PythonFaceService.PythonFaceException error) {
            return FaceResultDTO.builder().recognized(false).message(friendlyPythonMessage(error)).build();
        } catch (Exception e) {
            log.warn("Face stream error: {}", e.getMessage());
            return FaceResultDTO.builder().recognized(false).message("Không thể xử lý khuôn mặt. Vui lòng thử lại.").build();
        }
    }

    private Subject resolveRecognizedSubject(Integer label) {
        if (label == null) return null;
        Optional<Subject> opt = subjectService.findByFaceLabel(label);
        if (opt != null && opt.isPresent()) {
            return opt.get();
        }
        // Fallback for unit tests that stub getByFaceLabel() instead of findByFaceLabel()
        try {
            Subject fallback = subjectService.getByFaceLabel(label);
            if (fallback != null) {
                return fallback;
            }
        } catch (RuntimeException ignored) {
        }
        CompletableFuture.runAsync(() -> pythonFaceService.deleteSubjectFacesBestEffort(label));
        return null;
    }

    private Double asDouble(Object value) {
        return value instanceof Number n ? n.doubleValue() : null;
    }

    private String friendlyPythonMessage(PythonFaceService.PythonFaceException error) {
        return switch (error.getCode()) {
            case "FACE_NOT_FOUND" -> "Chưa phát hiện khuôn mặt. Vui lòng đưa khuôn mặt vào khung.";
            case "FACE_TOO_SMALL" -> "Khuôn mặt quá nhỏ hoặc không đầy đủ. Vui lòng lại gần camera.";
            case "FACE_MULTIPLE_FACES" -> "Chỉ được có một khuôn mặt trong khung hình.";
            case "FACE_BUSY" -> "Dịch vụ nhận diện khuôn mặt đang xử lý yêu cầu khác. Vui lòng thử lại sau.";
            default -> "Dịch vụ nhận diện khuôn mặt tạm thời không khả dụng. Vui lòng thử lại.";
        };
    }
}
