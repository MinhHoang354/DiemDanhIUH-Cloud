package face_recognition.service;

import face_recognition.dto.response.FaceDataAdminResponse;
import face_recognition.model.EnrollmentStatus;
import face_recognition.model.Subject;
import face_recognition.model.User;
import face_recognition.repository.ClassEnrollmentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.Objects;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;

@Slf4j
@Service
@RequiredArgsConstructor
public class FaceDataService {
    private final PythonFaceService pythonFaceService;
    private final SubjectService subjectService;
    private final FaceAuthorizationService authorizationService;
    private final FaceDuplicateAlertService alertService;
    private final TransactionTemplate transactionTemplate;
    private final TeacherScopeService scopeService;
    private final ClassEnrollmentRepository enrollmentRepository;
    private final ConcurrentHashMap<Long, ReentrantLock> subjectLocks = new ConcurrentHashMap<>();

    public record FaceCollectResponse(boolean success, int imageCount, String message, java.util.Map<String, Object> quality) {}
    public record FaceTrainResponse(boolean success, String message) {}

    public FaceCollectResponse collect(Long subjectId, String image, Authentication authentication) {
        return withSubjectLock(subjectId, () -> {
            Subject subject = authorizationService.requireAccessibleSubject(subjectId, authentication);
            int label = requireFaceLabel(subject);
            try {
                PythonFaceService.FaceCheckResult result = pythonFaceService.collectFace(image, label);
                return new FaceCollectResponse(true, result.imageCount(), result.message(), result.quality());
            } catch (PythonFaceService.PythonFaceException error) {
                throw mapPythonError(subject, error);
            } catch (Exception error) {
                throw unavailable(error);
            }
        });
    }

    public FaceCollectResponse collectBatch(Long subjectId, java.util.List<String> images, Authentication authentication) {
        return withSubjectLock(subjectId, () -> {
            if (images == null || images.isEmpty()) {
                throw new FaceOperationException(
                        "INVALID_IMAGE",
                        "Không có ảnh hợp lệ để thu thập.",
                        HttpStatus.BAD_REQUEST
                );
            }
            Subject subject = authorizationService.requireAccessibleSubject(subjectId, authentication);
            int label = requireFaceLabel(subject);
            try {
                PythonFaceService.FaceCheckResult result = pythonFaceService.collectFaceBatch(images, label);
                return new FaceCollectResponse(true, result.imageCount(), result.message(), result.quality());
            } catch (PythonFaceService.PythonFaceException error) {
                throw mapPythonError(subject, error);
            } catch (Exception error) {
                throw unavailable(error);
            }
        });
    }

    private int requireFaceLabel(Subject subject) {
        if (subject.getFaceLabel() != null) {
            return subject.getFaceLabel();
        }
        return subjectService.ensureFaceLabel(subject.getId());
    }

    public java.util.Map<String, Object> getSubjectQuality(Long subjectId, Authentication authentication) {
        Subject subject = authorizationService.requireAccessibleSubject(subjectId, authentication);
        if (subject.getFaceLabel() == null)
            return java.util.Map.of("total", 0, "good", 0, "warn", 0, "invalid", 0);
        try {
            return pythonFaceService.getSubjectQuality(subject.getFaceLabel());
        } catch (Exception error) {
            if (!Boolean.TRUE.equals(subject.getIsTrained())) {
                return java.util.Map.of("total", 0, "good", 0, "warn", 0, "invalid", 0);
            }
            throw unavailable(error);
        }
    }

    public FaceTrainResponse train(Long subjectId, Authentication authentication) {
        return withSubjectLock(subjectId, () -> {
            Subject subject = authorizationService.requireAccessibleSubject(subjectId, authentication);
            int label = requireFaceLabel(subject);
            int count;
            try {
                count = pythonFaceService.countSubjectFaces(label);
            } catch (Exception error) {
                throw unavailable(error);
            }
            if (count < 50) {
                throw new FaceOperationException(
                        "FACE_IMAGES_INCOMPLETE",
                        "Chưa đủ ảnh! Hiện có " + count + "/50",
                        HttpStatus.BAD_REQUEST
                );
            }

            try {
                boolean discardOnDuplicate = !Boolean.TRUE.equals(subject.getIsTrained());
                pythonFaceService.trainSubject(label, discardOnDuplicate);
                subjectService.markTrained(subjectId);
                alertService.resolveByRequest(subjectId);
                return new FaceTrainResponse(true, "Đã thu thập dữ liệu khuôn mặt thành công");
            } catch (PythonFaceService.PythonFaceException error) {
                throw mapPythonError(subject, error);
            } catch (Exception error) {
                throw unavailable(error);
            }
        });
    }

    public void resetOwnFace(Long subjectId, Authentication authentication) {
        withSubjectLock(subjectId, () -> {
            transactionTemplate.executeWithoutResult(status -> {
                authorizationService.requireAccessibleSubject(subjectId, authentication);
                resetFaceDataInternal(subjectId);
            });
            return null;
        });
    }

    public void resetFaceData(Long subjectId) {
        resetFaceData(subjectId, null);
    }

    public void resetFaceData(Long subjectId, Authentication authentication) {
        withSubjectLock(subjectId, () -> {
            transactionTemplate.executeWithoutResult(status -> {
                Subject subject = subjectService.findById(subjectId);
                scopeService.requireManageableSubject(subject, authentication);
                resetFaceDataInternal(subjectId);
            });
            return null;
        });
    }

    private void resetFaceDataInternal(Long subjectId) {
        Subject subject = subjectService.findById(subjectId);
        Integer faceLabel = subject.getFaceLabel();
        boolean wasTrained = Boolean.TRUE.equals(subject.getIsTrained());
        if (faceLabel != null) {
            if (wasTrained) {
                try {
                    pythonFaceService.deleteSubjectFaces(faceLabel);
                } catch (Exception error) {
                    log.warn("Face service unavailable while resetting face_label={}; continuing reset and scheduling async cleanup: {}",
                            faceLabel, error.getMessage());
                    CompletableFuture.runAsync(() -> pythonFaceService.deleteSubjectFacesBestEffort(faceLabel));
                }
            } else {
                CompletableFuture.runAsync(() -> pythonFaceService.deleteSubjectFacesBestEffort(faceLabel));
            }
        }
        subjectService.resetTrained(subjectId);
        alertService.releaseByOwner(subjectId);
    }

    public String deleteSubject(Long subjectId) {
        return deleteSubject(subjectId, null);
    }

    public String deleteSubject(Long subjectId, Authentication authentication) {
        return withSubjectLock(subjectId, () -> {
            final Integer[] labelToClean = new Integer[1];
            final String[] resultMessage = new String[]{"Xóa sinh viên thành công!"};

            transactionTemplate.executeWithoutResult(status -> {
                Subject subject = subjectService.findById(subjectId);
                scopeService.requireManageableSubject(subject, authentication);

                User caller = scopeService.currentUserOrNull(authentication);
                if (caller != null && scopeService.isLecturer(caller)) {
                    boolean hasStudentAccount = subject.getLinkedUser() != null;
                    boolean inOtherLecturerClass = enrollmentRepository.existsActiveOutsideOwnerClasses(
                            subjectId, caller.getId());
                    boolean createdByThisLecturer = subject.getCreatedBy() != null
                            && Objects.equals(subject.getCreatedBy().getId(), caller.getId());

                    if (hasStudentAccount || inOtherLecturerClass || !createdByThisLecturer) {
                        int removed = enrollmentRepository.markActiveAsLeftForSubjectAndOwner(
                                subjectId, caller.getId(), EnrollmentStatus.ACTIVE, EnrollmentStatus.LEFT, LocalDateTime.now());
                        if (removed > 0) {
                            resultMessage[0] = "Đã xóa sinh viên khỏi các lớp học của bạn.";
                            return;
                        }
                        throw new RuntimeException("Không thể xóa tài khoản sinh viên toàn hệ thống. Bạn chỉ có thể xóa sinh viên khỏi lớp của mình.");
                    }
                }

                labelToClean[0] = subject.getFaceLabel();
                alertService.releaseByOwner(subjectId);
                subjectService.deleteAfterFaceRemoval(subjectId);
                resultMessage[0] = "Đã xóa sinh viên thành công!";
            });

            if (labelToClean[0] != null) {
                int faceLabel = labelToClean[0];
                CompletableFuture.runAsync(() -> pythonFaceService.deleteSubjectFacesBestEffort(faceLabel));
            }

            return resultMessage[0];
        });
    }

    public FaceDataAdminResponse getAdminFaceData(Long subjectId) {
        return getAdminFaceData(subjectId, null);
    }

    public FaceDataAdminResponse getAdminFaceData(Long subjectId, Authentication authentication) {
        Subject subject = subjectService.findById(subjectId);
        scopeService.requireManageableSubject(subject, authentication);
        int imageCount = 0;
        if (subject.getFaceLabel() != null) {
            try {
                imageCount = pythonFaceService.countSubjectFaces(subject.getFaceLabel());
            } catch (Exception error) {
                if (!Boolean.TRUE.equals(subject.getIsTrained())) {
                    log.debug("Face service unreachable for untrained subjectId={}, degrading imageCount to 0", subjectId);
                    imageCount = 0;
                } else {
                    throw unavailable(error);
                }
            }
        }
        return new FaceDataAdminResponse(
                subject.getId(),
                subject.getIsTrained(),
                imageCount,
                alertService.getForAdmin(subjectId)
        );
    }

    private FaceOperationException mapPythonError(
            Subject requestSubject,
            PythonFaceService.PythonFaceException error
    ) {
        if ("FACE_DUPLICATE".equals(error.getCode())) {
            return new FaceOperationException(
                    "FACE_DUPLICATE",
                    "Khuôn mặt này đã được đăng ký cho tài khoản khác. Vui lòng liên hệ quản trị viên.",
                    HttpStatus.CONFLICT
            );
        }
        if ("FACE_RETRY_REQUIRED".equals(error.getCode())) {
            return new FaceOperationException(
                    "FACE_RETRY_REQUIRED",
                    "Chưa thể xác nhận khuôn mặt. Vui lòng nhìn thẳng vào camera và thử lại.",
                    HttpStatus.CONFLICT
            );
        }
        if ("FACE_NOT_FOUND".equals(error.getCode())) {
            return new FaceOperationException(
                    "FACE_NOT_FOUND",
                    "Không tìm thấy khuôn mặt. Vui lòng nhìn thẳng vào camera.",
                    HttpStatus.BAD_REQUEST
            );
        }
        if ("FACE_MULTIPLE_FACES".equals(error.getCode())) {
            return new FaceOperationException(
                    "FACE_MULTIPLE_FACES",
                    "Chỉ để một khuôn mặt trong khung hình.",
                    HttpStatus.BAD_REQUEST
            );
        }
        if ("FACE_TOO_SMALL".equals(error.getCode())) {
            return new FaceOperationException(
                    "FACE_TOO_SMALL",
                    "Khuôn mặt quá nhỏ hoặc không đầy đủ. Vui lòng lại gần camera.",
                    HttpStatus.BAD_REQUEST
            );
        }
        return unavailable(error);
    }

    private FaceOperationException unavailable(Exception error) {
        return new FaceOperationException(
                "FACE_SERVICE_UNAVAILABLE",
                "Dịch vụ nhận diện khuôn mặt tạm thời không khả dụng. Vui lòng thử lại.",
                HttpStatus.SERVICE_UNAVAILABLE
        );
    }

    private <T> T withSubjectLock(Long subjectId, Supplier<T> action) {
        ReentrantLock lock = subjectLocks.computeIfAbsent(subjectId, ignored -> new ReentrantLock());
        lock.lock();
        try {
            return action.get();
        } finally {
            lock.unlock();
        }
    }
}
