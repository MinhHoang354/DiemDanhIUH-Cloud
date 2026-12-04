package face_recognition.service;

import face_recognition.dto.request.SessionRequest;
import face_recognition.dto.response.*;
import face_recognition.model.*;
import face_recognition.model.AttendanceSession.SessionStatus;
import face_recognition.repository.*;
import face_recognition.specification.SessionSpecification;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SessionService {
    private final AttendanceSessionRepository sessionRepository;
    private final AttendanceRecordRepository recordRepository;
    private final ClassRoomService classRoomService;
    private final UserRepository userRepository;
    private final SubjectRepository subjectRepository;
    private final ClassEnrollmentRepository enrollmentRepository;
    private static final int MAX_SESSIONS = 20;

    public int closeExpiredSessions() {
        LocalDateTime now = LocalDateTime.now();
        List<AttendanceSession> expired = sessionRepository.findByStatusAndEndTimeBefore(SessionStatus.OPEN, now);
        for (AttendanceSession session : expired) {
            session.setStatus(SessionStatus.CLOSED);
            markAbsentForUncheckedSubjects(sessionRepository.save(session));
        }
        return expired.size();
    }

    public int backfillAbsentForClosedSessions() {
        List<AttendanceSession> closed = sessionRepository.findByStatus(SessionStatus.CLOSED);
        closed.forEach(this::markAbsentForUncheckedSubjects);
        return closed.size();
    }

    public AttendanceStatsResponse getAttendanceStats(Long userId) {
        Subject subject = subjectRepository.findByLinkedUser_Id(userId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy hồ sơ sinh viên gắn với user id: " + userId));
        Set<Long> activeClassIds = enrollmentRepository.findBySubject_IdAndStatus(subject.getId(), EnrollmentStatus.ACTIVE)
                .stream().map(e -> e.getClassRoom().getId()).collect(Collectors.toSet());
        if (activeClassIds.isEmpty()) return emptyStats();

        List<AttendanceSession> sessions = sessionRepository.findAll(Sort.by(Sort.Direction.DESC, "startTime")).stream()
                .filter(s -> s.getClassRoom() != null && activeClassIds.contains(s.getClassRoom().getId()))
                .filter(s -> s.getStatus() == SessionStatus.OPEN || s.getStatus() == SessionStatus.CLOSED)
                .limit(MAX_SESSIONS).toList();
        if (sessions.isEmpty()) return emptyStats();
        List<Long> ids = sessions.stream().map(AttendanceSession::getId).toList();
        Map<Long, AttendanceRecord.AttendanceStatus> statusMap = recordRepository
                .findBySubject_IdAndSession_IdIn(subject.getId(), ids).stream()
                .collect(Collectors.toMap(r -> r.getSession().getId(), AttendanceRecord::getStatus, (a,b)->b));
        List<AttendanceRecordItem> recent = new ArrayList<>();
        for (AttendanceSession session : sessions) {
            AttendanceRecord.AttendanceStatus status = statusMap.get(session.getId());
            if (status == null && session.getStatus() == SessionStatus.CLOSED) status = AttendanceRecord.AttendanceStatus.ABSENT;
            if (status == null) continue;
            recent.add(AttendanceRecordItem.builder().sessionId(session.getId()).sessionName(session.getName())
                    .date(session.getStartTime()).status(status.name()).build());
        }
        if (recent.isEmpty()) return emptyStats();
        long attended = recent.stream().filter(r -> "PRESENT".equals(r.getStatus()) || "LATE".equals(r.getStatus())).count();
        return AttendanceStatsResponse.builder().attendedSessions((int) attended).totalSessions(recent.size())
                .attendanceRate(Math.round(attended * 10000.0 / recent.size()) / 100.0).recentRecords(recent).build();
    }

    private AttendanceStatsResponse emptyStats() {
        return AttendanceStatsResponse.builder().attendedSessions(0).totalSessions(0).attendanceRate(0).recentRecords(List.of()).build();
    }

    public List<SessionResponse> getActiveSessions(Long classRoomId) {
        LocalDateTime now = LocalDateTime.now();
        return sessionRepository.findByStatus(SessionStatus.OPEN).stream()
                .filter(s -> s.getClassRoom() != null && Objects.equals(s.getClassRoom().getId(), classRoomId))
                .filter(s -> !s.getStartTime().isAfter(now))
                .filter(s -> s.getEndTime() == null || !s.getEndTime().isBefore(now))
                .map(this::toDTO).toList();
    }

    public List<SessionResponse> getMyActiveSessions(String username) {
        Subject subject = subjectRepository.findByLinkedUser_Username(username)
                .orElseThrow(() -> new RuntimeException("Tài khoản chưa liên kết với sinh viên!"));
        Set<Long> classIds = enrollmentRepository.findBySubject_IdAndStatus(subject.getId(), EnrollmentStatus.ACTIVE)
                .stream().map(e -> e.getClassRoom().getId()).collect(Collectors.toSet());
        LocalDateTime now = LocalDateTime.now();
        return sessionRepository.findByStatus(SessionStatus.OPEN).stream()
                .filter(s -> s.getClassRoom() != null && classIds.contains(s.getClassRoom().getId()))
                .filter(s -> !s.getStartTime().isAfter(now))
                .filter(s -> s.getEndTime() == null || !s.getEndTime().isBefore(now))
                .map(this::toDTO).toList();
    }

    public PagedResponse<SessionResponse> getAll(String search, String status, Long classId, int page, int size) {
        Specification<AttendanceSession> spec = SessionSpecification.filter(search, status, classId);
        Page<AttendanceSession> result = sessionRepository.findAll(spec, PageRequest.of(page,size,Sort.by(Sort.Direction.DESC,"createdAt")));
        return PagedResponse.of(result, this::toDTO);
    }

    public SessionResponse getById(Long id) { return toDTO(findById(id)); }
    public List<AttendanceSession> getOpenSessions() { return sessionRepository.findByStatus(SessionStatus.OPEN); }

    public SessionResponse create(SessionRequest request, Authentication auth) {
        validate(request); AttendanceSession entity=toEntity(request);
        if (auth != null) userRepository.findByUsername(auth.getName()).ifPresent(entity::setCreatedBy);
        return toDTO(sessionRepository.save(entity));
    }

    public SessionResponse update(Long id, SessionRequest request) {
        validate(request); AttendanceSession existing=findById(id);
        if (existing.getStatus()==SessionStatus.CLOSED) throw new RuntimeException("Không thể sửa buổi đã đóng!");
        existing.setName(request.getName()); existing.setLocation(request.getLocation());
        existing.setStartTime(request.getStartTime()); existing.setEndTime(request.getEndTime());
        if (request.getClassRoomId()!=null) existing.setClassRoom(classRoomService.findById(request.getClassRoomId()));
        syncClassSnapshot(existing);
        return toDTO(sessionRepository.save(existing));
    }

    public SessionResponse open(Long id) {
        AttendanceSession session=findById(id);
        if (session.getStatus() == SessionStatus.OPEN) throw new RuntimeException("Buổi điểm danh đã được mở!");
        if (session.getStatus()==SessionStatus.CLOSED) throw new RuntimeException("Buổi điểm danh đã đóng, không thể mở lại!");
        session.setStatus(SessionStatus.OPEN); return toDTO(sessionRepository.save(session));
    }

    public SessionResponse close(Long id) {
        AttendanceSession session=findById(id);
        if (session.getStatus()==SessionStatus.CLOSED) throw new RuntimeException("Buổi điểm danh đã đóng!");
        session.setStatus(SessionStatus.CLOSED); AttendanceSession saved=sessionRepository.save(session);
        markAbsentForUncheckedSubjects(saved); return toDTO(saved);
    }

    private void markAbsentForUncheckedSubjects(AttendanceSession session) {
        if (session.getClassRoom()==null || session.getStartTime()==null) return;
        List<Subject> classSubjects = enrollmentRepository.findEnrolledAt(session.getClassRoom().getId(), session.getStartTime())
                .stream().map(ClassEnrollment::getSubject).distinct().toList();
        List<Long> already = recordRepository.findSubjectIdsBySessionId(session.getId());
        List<AttendanceRecord> insert = classSubjects.stream().filter(s -> !already.contains(s.getId()))
                .map(s -> AttendanceRecord.builder().session(session).subject(s)
                        .status(AttendanceRecord.AttendanceStatus.ABSENT).method("SYSTEM").build()).toList();
        if (!insert.isEmpty()) recordRepository.saveAll(insert);
    }

    @Transactional
    public void delete(Long id) {
        AttendanceSession session=findById(id);
        if (session.getStatus() == SessionStatus.OPEN) throw new RuntimeException("Không thể xóa buổi đang mở!");
        recordRepository.deleteBySession_Id(id); session.setIsDeleted(true); sessionRepository.save(session);
    }

    // ── map ──────────────────────────────────────────────
    private SessionResponse toDTO(AttendanceSession s) {
        Integer total=recordRepository.countRecordsBySessionId(s.getId());
        Long classRoomId = s.getClassRoomIdSnapshot() != null
                ? s.getClassRoomIdSnapshot()
                : (s.getClassRoom()!=null ? s.getClassRoom().getId() : null);
        String classRoomName = s.getClassRoomNameSnapshot() != null
                ? s.getClassRoomNameSnapshot()
                : (s.getClassRoom()!=null ? s.getClassRoom().getName() : null);
        return SessionResponse.builder().id(s.getId()).name(s.getName()).location(s.getLocation())
                .startTime(s.getStartTime()).endTime(s.getEndTime()).status(s.getStatus()!=null?s.getStatus().name():null)
                .classRoomId(classRoomId)
                .classRoomName(classRoomName)
                .createdById(s.getCreatedBy()!=null?s.getCreatedBy().getId():null)
                .createdByUsername(s.getCreatedBy()!=null?s.getCreatedBy().getUsername():null)
                .createdAt(s.getCreatedAt()).totalRecords(total!=null?total:0).build();
    }

    private AttendanceSession toEntity(SessionRequest r) {
        AttendanceSession s=new AttendanceSession(); s.setName(r.getName()); s.setLocation(r.getLocation());
        s.setStartTime(r.getStartTime()); s.setEndTime(r.getEndTime());
        if (r.getClassRoomId()!=null) s.setClassRoom(classRoomService.findById(r.getClassRoomId()));
        syncClassSnapshot(s);
        return s;
    }

    private void syncClassSnapshot(AttendanceSession session) {
        ClassRoom room = session.getClassRoom();
        if (room == null) {
            session.setClassRoomIdSnapshot(null);
            session.setClassRoomCodeSnapshot(null);
            session.setClassRoomNameSnapshot(null);
            return;
        }
        session.setClassRoomIdSnapshot(room.getId());
        session.setClassRoomCodeSnapshot(room.getCode());
        session.setClassRoomNameSnapshot(room.getName());
    }

    public AttendanceSession findById(Long id) { return sessionRepository.findById(id).orElseThrow(() -> new RuntimeException("Không tìm thấy buổi điểm danh id: "+id)); }
    private void validate(SessionRequest r) {
        if (r.getName()==null || r.getName().isBlank()) throw new RuntimeException("Tên buổi không được để trống!");
        if (r.getStartTime()==null) throw new RuntimeException("Thời gian bắt đầu không được để trống!");
        if (r.getEndTime()!=null && r.getEndTime().isBefore(r.getStartTime())) throw new RuntimeException("Thời gian kết thúc phải sau thời gian bắt đầu!");
    }
}
