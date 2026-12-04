package face_recognition.service;

import face_recognition.model.FaceDuplicateAlert;
import face_recognition.model.FaceDuplicateAlertStatus;
import face_recognition.model.Subject;
import face_recognition.repository.FaceDuplicateAlertRepository;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class FaceDuplicateAlertServiceTest {

    @Test
    void repeatedDetectionUpdatesTheSameAlert() {
        FaceDuplicateAlertRepository repository = mock(FaceDuplicateAlertRepository.class);
        FaceDuplicateAlertService service = new FaceDuplicateAlertService(repository);
        Subject request = Subject.builder().id(2L).build();
        Subject owner = Subject.builder().id(1L).build();
        FaceDuplicateAlert existing = FaceDuplicateAlert.builder()
                .id(5L).requestSubject(request).ownerSubject(owner)
                .status(FaceDuplicateAlertStatus.RELEASED)
                .bestDistance(0.49).matchedImages(3).build();
        when(repository.findByRequestSubjectIdAndOwnerSubjectId(2L, 1L))
                .thenReturn(Optional.of(existing));
        when(repository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        FaceDuplicateAlert result = service.recordDuplicate(request, owner, 0.41, 4);

        assertEquals(5L, result.getId());
        assertEquals(FaceDuplicateAlertStatus.OPEN, result.getStatus());
        assertEquals(0.41, result.getBestDistance());
        assertEquals(4, result.getMatchedImages());
        verify(repository, times(1)).save(existing);
        verify(repository, never()).delete(any());
    }

    @Test
    void releaseAndResolveKeepAlertHistory() {
        FaceDuplicateAlertRepository repository = mock(FaceDuplicateAlertRepository.class);
        FaceDuplicateAlertService service = new FaceDuplicateAlertService(repository);
        FaceDuplicateAlert owned = FaceDuplicateAlert.builder().status(FaceDuplicateAlertStatus.OPEN).build();
        FaceDuplicateAlert requested = FaceDuplicateAlert.builder().status(FaceDuplicateAlertStatus.OPEN).build();
        when(repository.findByOwnerSubjectIdAndStatus(1L, FaceDuplicateAlertStatus.OPEN))
                .thenReturn(List.of(owned));
        when(repository.findByRequestSubjectIdAndStatusIn(eq(2L), anyList()))
                .thenReturn(List.of(requested));

        service.releaseByOwner(1L);
        service.resolveByRequest(2L);

        assertEquals(FaceDuplicateAlertStatus.RELEASED, owned.getStatus());
        assertEquals(FaceDuplicateAlertStatus.RESOLVED, requested.getStatus());
        verify(repository, times(2)).saveAll(any());
        verify(repository, never()).deleteAll(any());
    }
}
