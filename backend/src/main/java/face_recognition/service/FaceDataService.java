package face_recognition.service;

import face_recognition.model.Subject;
import face_recognition.dto.response.FaceDataAdminResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;

@Service
@RequiredArgsConstructor
public class FaceDataService {
    private final PythonFaceService pythonFaceService;
    private final SubjectService subjectService;
    private final FaceAuthorizationService authorizationService;
    private final FaceDuplicateAlertService alertService;
    private final TransactionTemplate transactionTemplate;
    private final ConcurrentHashMap<Long, ReentrantLock> subjectLocks = new ConcurrentHashMap<>();

    public record FaceCollectResponse(boolean success, int imageCount, String message, java.util.Map<String, Object> quality) {}
    public record FaceTrainResponse(boolean success, String message) {}

    public FaceCollectResponse collect(Long subjectId, String image, Authentication authentication) {
        return withSubjectLock(subjectId, () -> {
            Subject subject = authorizationService.requireAccessibleSubject(subjectId, authentication);
            try {
                PythonFaceService.FaceCheckResult result = pythonFaceService.collectFace(image, subject.getFaceLabel());
                return new FaceCollectResponse(true, result.imageCount(), result.message(), result.quality());
            } catch (PythonFaceService.PythonFaceException error) {
                throw mapPythonError(subject, error);
            } catch (Exception error) {
                throw unavailable(error);
            }
        });
    }

    public java.util.Map<String, Object> getSubjectQuality(Long subjectId, Authentication authentication) {
        Subject subject = authorizationService.requireAccessibleSubject(subjectId, authentication);
        if (subject.getFaceLabel() == null)
            return java.util.Map.of("total", 0, "good", 0, "warn", 0, "invalid", 0);
        try {
            return pythonFaceService.getSubjectQuality(subject.getFaceLabel());
        } catch (Exception error) {
            throw unavailable(error);
        }
    }

    public FaceTrainResponse train(Long subjectId, Authentication authentication) {
        return withSubjectLock(subjectId, () -> {
            Subject subject = authorizationService.requireAccessibleSubject(subjectId, authentication);
            int count;
            try {
                count = pythonFaceService.countSubjectFaces(subject.getFaceLabel());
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
                pythonFaceService.trainSubject(subject.getFaceLabel(), discardOnDuplicate);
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
        withSubjectLock(subjectId, () -> {
            transactionTemplate.executeWithoutResult(status -> resetFaceDataInternal(subjectId));
            return null;
        });
    }

    private void resetFaceDataInternal(Long subjectId) {
        Subject subject = subjectService.findById(subjectId);
        if (subject.getFaceLabel() != null) {
            try {
                pythonFaceService.deleteSubjectFaces(subject.getFaceLabel());
            } catch (Exception error) {
                throw unavailable(error);
            }
        }
        subjectService.resetTrained(subjectId);
        alertService.releaseByOwner(subjectId);
    }

    public void deleteSubject(Long subjectId) {
        withSubjectLock(subjectId, () -> {
            transactionTemplate.executeWithoutResult(status -> {
                Subject subject = subjectService.findById(subjectId);
                if (subject.getFaceLabel() != null) {
                    try {
                        pythonFaceService.deleteSubjectFaces(subject.getFaceLabel());
                    } catch (Exception error) {
                        throw unavailable(error);
                    }
                }
                alertService.releaseByOwner(subjectId);
                subjectService.deleteAfterFaceRemoval(subjectId);
            });
            return null;
        });
    }

    public FaceDataAdminResponse getAdminFaceData(Long subjectId) {
        Subject subject = subjectService.findById(subjectId);
        int imageCount = 0;
        if (subject.getFaceLabel() != null) {
            try {
                imageCount = pythonFaceService.countSubjectFaces(subject.getFaceLabel());
            } catch (Exception error) {
                throw unavailable(error);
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
