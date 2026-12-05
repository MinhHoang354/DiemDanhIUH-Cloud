package face_recognition.service;

import face_recognition.dto.request.SessionRequest;
import face_recognition.dto.response.*;
import face_recognition.model.*;
import face_recognition.model.AttendanceSession.SessionStatus;
import face_recognition.repository.*;
import face_recognition.specification.SessionSpecification;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SessionService {
    private final AttendanceSessionRepository sessionRepository;
    private final AttendanceRecordRepository recordRepository;
    private final ClassRoomService classRoomService;
    private final UserRepository userRepository;
    private final SubjectRepository subjectRepository;
    private final ClassEnrollmentRepository enrollmentRepository;
    private final TeacherScopeService scopeService;
    private static final int MAX_SESSIONS = 20;

    @Scheduled(fixedDelay = 120_000L, initialDelay = 60_000L)
    public void scheduledCloseExpiredSessions() {
        try {
            int closed = closeExpiredSessions();
            if (closed > 0) {
                log.info("Auto-closed {} expired attendance session(s)", closed);
            }
        } catch (Exception ex) {
            log.debug("Scheduled closeExpiredSessions skipped: {}", ex.getMessage());
        }
    }

    @Transactional
    public int closeExpiredSessions() {
        LocalDateTime now = LocalDateTime.now();
        Long ownerId = scopeService.scopedOwnerIdOrNull();
        List<AttendanceSession> expired = sessionRepository.findByStatusAndEndTimeBefore(SessionStatus.OPEN, now);
        if (ownerId != null) {
            expired = expired.stream()
                    .filter(s -> s.getClassRoom() != null
                            && s.getClassRoom().getOwner() != null
                            && Objects.equals(s.getClassRoom().getOwner().getId(), ownerId))
                    .toList();
        }
        for (AttendanceSession session : expired) {
            session.setStatus(SessionStatus.CLOSED);
            markAbsentForUncheckedSubjects(sessionRepository.save(session));
        }
        return expired.size();
    }

    public int backfillAbsentForClosedSessions() {
        Long ownerId = scopeService.scopedOwnerIdOrNull();
        List<AttendanceSession> closed = sessionRepository.findByStatus(SessionStatus.CLOSED);
        if (ownerId != null) {
            closed = closed.stream()
                    .filter(s -> s.getClassRoom() != null
                            && s.getClassRoom().getOwner() != null
                            && Objects.equals(s.getClassRoom().getOwner().getId(), ownerId))
                    .toList();
        }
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
                .collect(Collectors.toMap(r -> r.getSession().getId(), AttendanceRecord::getStatus, (a, b) -> b));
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
        ClassRoom room = classRoomService.findById(classRoomId);
        scopeService.requireOwnedClass(room);
        LocalDateTime now = LocalDateTime.now();
        return sessionRepository.findByStatus(SessionStatus.OPEN).stream()
                .filter(s -> s.getClassRoom() != null && Objects.equals(s.getClassRoom().getId(), classRoomId))
                .filter(s -> s.getEndTime() == null || !s.getEndTime().isBefore(now))
                .sorted(Comparator.comparing(AttendanceSession::getStartTime, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::toDTO).toList();
    }

    public List<SessionResponse> getMyActiveSessions(String username) {
        Subject subject = subjectRepository.findByLinkedUser_Username(username)
                .orElseThrow(() -> new RuntimeException("Tài khoản chưa liên kết với sinh viên!"));
        Set<Long> classIds = enrollmentRepository.findBySubject_IdAndStatus(subject.getId(), EnrollmentStatus.ACTIVE)
                .stream().map(e -> e.getClassRoom().getId()).collect(Collectors.toSet());
        if (classIds.isEmpty()) {
            return List.of();
        }
        LocalDateTime now = LocalDateTime.now();
        List<AttendanceSession> openSessions = sessionRepository.findByStatus(SessionStatus.OPEN).stream()
                .filter(s -> s.getClassRoom() != null && classIds.contains(s.getClassRoom().getId()))
                .filter(s -> s.getEndTime() == null || !s.getEndTime().isBefore(now))
                .sorted(Comparator.comparing(AttendanceSession::getStartTime, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();

        if (openSessions.isEmpty()) {
            return List.of();
        }
        List<Long> ids = openSessions.stream().map(AttendanceSession::getId).toList();
        Map<Long, AttendanceRecord.AttendanceStatus> myStatuses = recordRepository
                .findBySubject_IdAndSession_IdIn(subject.getId(), ids).stream()
                .collect(Collectors.toMap(r -> r.getSession().getId(), AttendanceRecord::getStatus, (a, b) -> b));

        return openSessions.stream().map(s -> {
            SessionResponse dto = toDTO(s);
            AttendanceRecord.AttendanceStatus st = myStatuses.get(s.getId());
            dto.setAlreadyCheckedIn(st == AttendanceRecord.AttendanceStatus.PRESENT || st == AttendanceRecord.AttendanceStatus.LATE);
            dto.setMyAttendanceStatus(st != null ? st.name() : null);
            return dto;
        }).toList();
    }

    @Transactional(readOnly = true)
    public SessionRosterResponse getSessionRoster(Long sessionId, String search, String statusFilter, int page, int size) {
        AttendanceSession session = findById(sessionId);
        scopeService.requireOwnedSession(session);
        Long classId = session.getClassRoom() != null
                ? session.getClassRoom().getId()
                : session.getClassRoomIdSnapshot();

        List<AttendanceRecord> existingRecords = recordRepository.findBySessionIdWithSubject(sessionId);
        Map<Long, AttendanceRecord> recordBySubject = new HashMap<>();
        for (AttendanceRecord r : existingRecords) {
            if (r.getSubject() != null) {
                recordBySubject.put(r.getSubject().getId(), r);
            }
        }

        Map<Long, Subject> rosterSubjects = new LinkedHashMap<>();
        if (classId != null) {
            for (ClassEnrollment e : enrollmentRepository.findAllActiveMembersWithSubject(classId, EnrollmentStatus.ACTIVE)) {
                if (e.getSubject() != null) {
                    rosterSubjects.put(e.getSubject().getId(), e.getSubject());
                }
            }
        }
        for (AttendanceRecord r : existingRecords) {
            if (r.getSubject() != null) {
                rosterSubjects.putIfAbsent(r.getSubject().getId(), r.getSubject());
            }
        }

        List<SessionRosterItemResponse> allItems = new ArrayList<>(rosterSubjects.size());
        int presentCount = 0;
        int lateCount = 0;
        int excusedCount = 0;
        int absentCount = 0;
        int notCheckedCount = 0;

        for (Subject s : rosterSubjects.values()) {
            AttendanceRecord r = recordBySubject.get(s.getId());
            String st;
            if (r != null && r.getStatus() != null) {
                st = r.getStatus().name();
            } else {
                st = (session.getStatus() == SessionStatus.CLOSED) ? "ABSENT" : "NOT_CHECKED";
            }

            switch (st) {
                case "PRESENT" -> presentCount++;
                case "LATE" -> lateCount++;
                case "EXCUSED" -> excusedCount++;
                case "ABSENT" -> absentCount++;
                default -> notCheckedCount++;
            }

            allItems.add(SessionRosterItemResponse.builder()
                    .subjectId(s.getId())
                    .fullName(s.getFullName())
                    .studentCode(s.getStudentCode())
                    .username(s.getLinkedUser() != null ? s.getLinkedUser().getUsername() : null)
                    .isTrained(Boolean.TRUE.equals(s.getIsTrained()))
                    .attendanceStatus(st)
                    .checkedAt(r != null ? r.getCheckedAt() : null)
                    .method(r != null ? r.getMethod() : null)
                    .note(r != null ? r.getNote() : null)
                    .build());
        }

        allItems.sort(Comparator
                .comparingInt((SessionRosterItemResponse item) -> statusSortOrder(item.getAttendanceStatus()))
                .thenComparing(item -> item.getFullName() == null ? "" : item.getFullName(), String.CASE_INSENSITIVE_ORDER));

        String q = search == null ? "" : search.trim().toLowerCase();
        String sf = statusFilter == null ? "" : statusFilter.trim().toUpperCase();

        List<SessionRosterItemResponse> filtered = allItems.stream()
                .filter(item -> sf.isEmpty() || "ALL".equals(sf) || sf.equals(item.getAttendanceStatus()))
                .filter(item -> q.isEmpty()
                        || (item.getFullName() != null && item.getFullName().toLowerCase().contains(q))
                        || (item.getStudentCode() != null && item.getStudentCode().toLowerCase().contains(q))
                        || (item.getUsername() != null && item.getUsername().toLowerCase().contains(q)))
                .toList();

        int safeSize = Math.max(1, Math.min(size, 200));
        int safePage = Math.max(0, page);
        int totalElements = filtered.size();
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);
        int fromIdx = Math.min(safePage * safeSize, totalElements);
        int toIdx = Math.min(fromIdx + safeSize, totalElements);
        List<SessionRosterItemResponse> pageContent = filtered.subList(fromIdx, toIdx);

        String className = session.getClassRoomNameSnapshot() != null
                ? session.getClassRoomNameSnapshot()
                : (session.getClassRoom() != null ? session.getClassRoom().getName() : null);

        return SessionRosterResponse.builder()
                .sessionId(session.getId())
                .sessionName(session.getName())
                .sessionStatus(session.getStatus() != null ? session.getStatus().name() : null)
                .classRoomId(classId)
                .classRoomName(className)
                .totalEnrolled(rosterSubjects.size())
                .presentCount(presentCount)
                .lateCount(lateCount)
                .excusedCount(excusedCount)
                .absentCount(absentCount)
                .notCheckedCount(notCheckedCount)
                .content(pageContent)
                .currentPage(safePage)
                .totalPages(totalPages)
                .totalElements(totalElements)
                .pageSize(safeSize)
                .hasNext(safePage + 1 < totalPages)
                .hasPrevious(safePage > 0)
                .build();
    }

    private int statusSortOrder(String st) {
        return switch (st == null ? "" : st) {
            case "NOT_CHECKED" -> 0;
            case "ABSENT" -> 1;
            case "LATE" -> 2;
            case "EXCUSED" -> 3;
            case "PRESENT" -> 4;
            default -> 5;
        };
    }

    public PagedResponse<SessionResponse> getAll(String search, String status, Long classId, int page, int size) {
        Long ownerId = scopeService.scopedOwnerIdOrNull();
        Specification<AttendanceSession> spec = SessionSpecification.filter(search, status, classId, ownerId);
        Page<AttendanceSession> result = sessionRepository.findAll(spec, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt")));
        return PagedResponse.of(result, this::toDTO);
    }

    public SessionResponse getById(Long id) {
        AttendanceSession session = findById(id);
        scopeService.requireOwnedSession(session);
        return toDTO(session);
    }

    public List<AttendanceSession> getOpenSessions() {
        return sessionRepository.findByStatus(SessionStatus.OPEN);
    }

    public SessionResponse create(SessionRequest request, Authentication auth) {
        validate(request);
        ClassRoom room = classRoomService.findOwnedById(request.getClassRoomId());
        AttendanceSession entity = toEntity(request, room);
        if (Boolean.TRUE.equals(request.getOpenImmediately())) {
            entity.setStatus(SessionStatus.OPEN);
        }
        User creator = scopeService.currentUserOrNull(auth);
        if (creator != null) {
            entity.setCreatedBy(creator);
        } else if (auth != null) {
            userRepository.findByUsername(auth.getName()).ifPresent(entity::setCreatedBy);
        }
        return toDTO(sessionRepository.save(entity));
    }

    public SessionResponse update(Long id, SessionRequest request) {
        validate(request);
        AttendanceSession existing = findById(id);
        scopeService.requireOwnedSession(existing);
        if (existing.getStatus() == SessionStatus.CLOSED) throw new RuntimeException("Không thể sửa buổi đã đóng!");
        existing.setName(request.getName());
        existing.setLocation(request.getLocation());
        existing.setStartTime(request.getStartTime());
        existing.setEndTime(request.getEndTime());
        if (request.getClassRoomId() != null) {
            existing.setClassRoom(classRoomService.findOwnedById(request.getClassRoomId()));
        }
        syncClassSnapshot(existing);
        return toDTO(sessionRepository.save(existing));
    }

    public SessionResponse open(Long id) {
        AttendanceSession session = findById(id);
        scopeService.requireOwnedSession(session);
        if (session.getStatus() == SessionStatus.OPEN) throw new RuntimeException("Buổi điểm danh đã được mở!");
        if (session.getStatus() == SessionStatus.CLOSED) throw new RuntimeException("Buổi điểm danh đã đóng, không thể mở lại!");
        LocalDateTime now = LocalDateTime.now();
        if (session.getEndTime() != null && session.getEndTime().isBefore(now)) {
            throw new RuntimeException("Buổi điểm danh đã quá thời gian kết thúc, vui lòng cập nhật lại thời gian trước khi mở!");
        }
        session.setStatus(SessionStatus.OPEN);
        return toDTO(sessionRepository.save(session));
    }

    @Transactional
    public SessionResponse close(Long id) {
        AttendanceSession session = findById(id);
        scopeService.requireOwnedSession(session);
        if (session.getStatus() == SessionStatus.CLOSED) throw new RuntimeException("Buổi điểm danh đã đóng!");
        session.setStatus(SessionStatus.CLOSED);
        AttendanceSession saved = sessionRepository.save(session);
        markAbsentForUncheckedSubjects(saved);
        return toDTO(saved);
    }

    private void markAbsentForUncheckedSubjects(AttendanceSession session) {
        if (session.getClassRoom() == null) return;
        Long classId = session.getClassRoom().getId();
        Map<Long, Subject> subjectMap = new LinkedHashMap<>();
        for (ClassEnrollment e : enrollmentRepository.findAllActiveMembersWithSubject(classId, EnrollmentStatus.ACTIVE)) {
            if (e.getSubject() != null) subjectMap.put(e.getSubject().getId(), e.getSubject());
        }
        if (session.getStartTime() != null) {
            for (ClassEnrollment e : enrollmentRepository.findEnrolledAt(classId, session.getStartTime())) {
                if (e.getSubject() != null) subjectMap.putIfAbsent(e.getSubject().getId(), e.getSubject());
            }
        }
        Set<Long> already = new HashSet<>(recordRepository.findSubjectIdsBySessionId(session.getId()));
        List<AttendanceRecord> insert = subjectMap.values().stream()
                .filter(s -> !already.contains(s.getId()))
                .map(s -> AttendanceRecord.builder().session(session).subject(s)
                        .status(AttendanceRecord.AttendanceStatus.ABSENT).method("SYSTEM").build()).toList();
        if (!insert.isEmpty()) recordRepository.saveAll(insert);
    }

    @Transactional
    public void delete(Long id) {
        AttendanceSession session = findById(id);
        scopeService.requireOwnedSession(session);
        if (session.getStatus() == SessionStatus.OPEN) throw new RuntimeException("Không thể xóa buổi đang mở!");
        recordRepository.deleteBySession_Id(id);
        session.setIsDeleted(true);
        sessionRepository.save(session);
    }

    private SessionResponse toDTO(AttendanceSession s) {
        Integer total = recordRepository.countRecordsBySessionId(s.getId());
        Integer present = recordRepository.countPresentOrLateBySessionId(s.getId());
        Long classRoomId = s.getClassRoomIdSnapshot() != null
                ? s.getClassRoomIdSnapshot()
                : (s.getClassRoom() != null ? s.getClassRoom().getId() : null);
        String classRoomName = s.getClassRoomNameSnapshot() != null
                ? s.getClassRoomNameSnapshot()
                : (s.getClassRoom() != null ? s.getClassRoom().getName() : null);
        int enrolled = 0;
        if (s.getClassRoom() != null) {
            enrolled = (int) enrollmentRepository.countVisibleActiveMembersByClassId(
                    s.getClassRoom().getId(), EnrollmentStatus.ACTIVE);
        }
        return SessionResponse.builder().id(s.getId()).name(s.getName()).location(s.getLocation())
                .startTime(s.getStartTime()).endTime(s.getEndTime()).status(s.getStatus() != null ? s.getStatus().name() : null)
                .classRoomId(classRoomId)
                .classRoomName(classRoomName)
                .createdById(s.getCreatedBy() != null ? s.getCreatedBy().getId() : null)
                .createdByUsername(s.getCreatedBy() != null ? s.getCreatedBy().getUsername() : null)
                .createdAt(s.getCreatedAt())
                .totalRecords(total != null ? total : 0)
                .presentCount(present != null ? present : 0)
                .totalEnrolled(enrolled)
                .build();
    }

    private AttendanceSession toEntity(SessionRequest r, ClassRoom room) {
        AttendanceSession s = new AttendanceSession();
        s.setName(r.getName());
        s.setLocation(r.getLocation());
        s.setStartTime(r.getStartTime());
        s.setEndTime(r.getEndTime());
        s.setClassRoom(room);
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

    public AttendanceSession findById(Long id) {
        return sessionRepository.findById(id).orElseThrow(() -> new RuntimeException("Không tìm thấy buổi điểm danh id: " + id));
    }

    private void validate(SessionRequest r) {
        if (r.getName() == null || r.getName().isBlank()) throw new RuntimeException("Tên buổi không được để trống!");
        if (r.getClassRoomId() == null) throw new RuntimeException("Vui lòng chọn lớp học cho buổi điểm danh!");
        if (r.getStartTime() == null) throw new RuntimeException("Thời gian bắt đầu không được để trống!");
        if (r.getEndTime() != null && !r.getEndTime().isAfter(r.getStartTime())) throw new RuntimeException("Thời gian kết thúc phải sau thời gian bắt đầu!");
    }
}
