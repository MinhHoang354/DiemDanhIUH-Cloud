package face_recognition.service;

import face_recognition.dto.response.FaceAlertAdminResponse;
import face_recognition.model.FaceDuplicateAlert;
import face_recognition.model.FaceDuplicateAlertStatus;
import face_recognition.model.Subject;
import face_recognition.repository.FaceDuplicateAlertRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class FaceDuplicateAlertService {
    private final FaceDuplicateAlertRepository repository;

    @Transactional
    public FaceDuplicateAlert recordDuplicate(Subject request, Subject owner, double bestDistance, int matchedImages) {
        LocalDateTime now = LocalDateTime.now();
        FaceDuplicateAlert alert = repository
                .findByRequestSubjectIdAndOwnerSubjectId(request.getId(), owner.getId())
                .orElseGet(() -> FaceDuplicateAlert.builder()
                        .requestSubject(request)
                        .ownerSubject(owner)
                        .firstDetectedAt(now)
                        .build());
        alert.setStatus(FaceDuplicateAlertStatus.OPEN);
        alert.setBestDistance(bestDistance);
        alert.setMatchedImages(matchedImages);
        alert.setOwnerSubjectIdSnapshot(owner.getId());
        alert.setOwnerFullNameSnapshot(owner.getFullName());
        alert.setOwnerStudentCodeSnapshot(owner.getStudentCode());
        alert.setLastDetectedAt(now);
        return repository.save(alert);
    }

    @Transactional
    public void releaseByOwner(Long ownerSubjectId) {
        List<FaceDuplicateAlert> alerts = repository.findByOwnerSubjectIdAndStatus(
                ownerSubjectId, FaceDuplicateAlertStatus.OPEN);
        alerts.forEach(alert -> alert.setStatus(FaceDuplicateAlertStatus.RELEASED));
        repository.saveAll(alerts);
    }

    @Transactional
    public void resolveByRequest(Long requestSubjectId) {
        List<FaceDuplicateAlert> alerts = repository.findByRequestSubjectIdAndStatusIn(
                requestSubjectId,
                List.of(FaceDuplicateAlertStatus.OPEN, FaceDuplicateAlertStatus.RELEASED));
        alerts.forEach(alert -> alert.setStatus(FaceDuplicateAlertStatus.RESOLVED));
        repository.saveAll(alerts);
    }

    public List<FaceAlertAdminResponse> getForAdmin(Long requestSubjectId) {
        return repository.findByRequestSubjectIdOrderByLastDetectedAtDesc(requestSubjectId)
                .stream().map(this::toResponse).toList();
    }

    private FaceAlertAdminResponse toResponse(FaceDuplicateAlert alert) {
        return new FaceAlertAdminResponse(
                alert.getId(), alert.getRequestSubject().getId(), alert.getOwnerSubjectIdSnapshot(),
                alert.getOwnerFullNameSnapshot(), alert.getOwnerStudentCodeSnapshot(), alert.getStatus(),
                alert.getBestDistance(), alert.getMatchedImages(),
                alert.getFirstDetectedAt(), alert.getLastDetectedAt());
    }
}
