package face_recognition.service;

import face_recognition.dto.request.ScheduleRequest;
import face_recognition.dto.response.PagedResponse;
import face_recognition.dto.response.ScheduleResponse;
import face_recognition.model.AttendanceSession;
import face_recognition.model.ClassRoom;
import face_recognition.model.EnrollmentStatus;
import face_recognition.model.Schedule;
import face_recognition.model.Subject;
import face_recognition.repository.AttendanceSessionRepository;
import face_recognition.repository.ClassEnrollmentRepository;
import face_recognition.repository.ScheduleRepository;
import face_recognition.repository.SubjectRepository;
import face_recognition.specification.ScheduleSpecification;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.*;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ScheduleService {

    private final ScheduleRepository scheduleRepository;
    private final AttendanceSessionRepository sessionRepository;
    private final ClassRoomService classRoomService;
    private final ClassEnrollmentRepository enrollmentRepository;
    private final SubjectRepository subjectRepository;
    private final TeacherScopeService scopeService;

    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private static final Map<DayOfWeek, String> DAY_LABELS = Map.of(
            DayOfWeek.MONDAY,    "Thứ 2",
            DayOfWeek.TUESDAY,   "Thứ 3",
            DayOfWeek.WEDNESDAY, "Thứ 4",
            DayOfWeek.THURSDAY,  "Thứ 5",
            DayOfWeek.FRIDAY,    "Thứ 6",
            DayOfWeek.SATURDAY,  "Thứ 7",
            DayOfWeek.SUNDAY,    "Chủ nhật"
    );

    public PagedResponse<ScheduleResponse> getAll(String search, Long classId, int page, int size) {
        Long ownerId = scopeService.scopedOwnerIdOrNull();
        Specification<Schedule> spec = ScheduleSpecification.filter(search, classId, ownerId);
        PageRequest pageable = PageRequest.of(page, size, Sort.by("dayOfWeek", "startTime"));
        return PagedResponse.of(scheduleRepository.findAll(spec, pageable), this::toDTO);
    }

    public List<ScheduleResponse> getMySchedules(String username) {
        Subject subject = subjectRepository.findByLinkedUser_Username(username)
                .orElseThrow(() -> new RuntimeException("Tài khoản chưa liên kết với sinh viên!"));
        Set<Long> activeClassIds = enrollmentRepository.findBySubject_IdAndStatus(subject.getId(), EnrollmentStatus.ACTIVE)
                .stream().map(e -> e.getClassRoom().getId()).collect(Collectors.toSet());
        if (activeClassIds.isEmpty()) return List.of();
        return scheduleRepository.findAll().stream()
                .filter(s -> Boolean.TRUE.equals(s.getIsActive()))
                .filter(s -> s.getClassRoom() != null && activeClassIds.contains(s.getClassRoom().getId()))
                .sorted(Comparator.comparing(Schedule::getDayOfWeek, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Schedule::getStartTime, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(this::toDTO).toList();
    }

    public ScheduleResponse getById(Long id) {
        Schedule schedule = findById(id);
        scopeService.requireOwnedSchedule(schedule);
        return toDTO(schedule);
    }

    public ScheduleResponse create(ScheduleRequest request) {
        validate(request);
        if (request.getClassRoomId() == null) {
            throw new RuntimeException("Vui lòng chọn lớp học cho lịch học!");
        }
        Schedule entity = toEntity(request);
        entity.setIsActive(true);
        return toDTO(scheduleRepository.save(entity));
    }

    public ScheduleResponse update(Long id, ScheduleRequest request) {
        validate(request);
        Schedule existing = findById(id);
        scopeService.requireOwnedSchedule(existing);
        updateEntity(existing, request);
        return toDTO(scheduleRepository.save(existing));
    }

    @Transactional
    public void delete(Long id) {
        Schedule schedule = findById(id);
        scopeService.requireOwnedSchedule(schedule);
        schedule.setIsDeleted(true);
        scheduleRepository.save(schedule);
    }

    public ScheduleResponse toggleActive(Long id) {
        Schedule schedule = findById(id);
        scopeService.requireOwnedSchedule(schedule);
        schedule.setIsActive(!Boolean.TRUE.equals(schedule.getIsActive()));
        return toDTO(scheduleRepository.save(schedule));
    }

    @Scheduled(cron = "0 1 0 * * *")
    public void generateSessionsForToday() {
        LocalDateTime now = LocalDateTime.now(VN_ZONE);
        LocalDate today = now.toLocalDate();
        DayOfWeek todayDw = today.getDayOfWeek();

        List<Schedule> schedules = scheduleRepository
                .findByIsActiveTrueAndDayOfWeek(todayDw);

        for (Schedule s : schedules) {
            if (s.getValidFrom() != null && today.isBefore(s.getValidFrom())) continue;
            if (s.getValidTo() != null && today.isAfter(s.getValidTo())) continue;

            LocalDateTime start = LocalDateTime.of(today, s.getStartTime());
            LocalDateTime end = s.getEndTime() != null
                    ? LocalDateTime.of(today, s.getEndTime()) : null;
            if (end != null && end.isBefore(now)) continue;

            boolean exists = sessionRepository.findAll().stream().anyMatch(ses ->
                    ses.getClassRoom() != null
                            && s.getClassRoom() != null
                            && ses.getClassRoom().getId().equals(s.getClassRoom().getId())
                            && ses.getStartTime() != null
                            && ses.getStartTime().toLocalDate().equals(today)
                            && ses.getName().equals(buildSessionName(s, today))
            );

            if (!exists) {
                ClassRoom room = s.getClassRoom();
                AttendanceSession.SessionStatus initialStatus =
                        (!now.isBefore(start) && (end == null || !now.isAfter(end)))
                                ? AttendanceSession.SessionStatus.OPEN
                                : AttendanceSession.SessionStatus.PENDING;
                AttendanceSession session = AttendanceSession.builder()
                        .name(buildSessionName(s, today))
                        .location(s.getLocation())
                        .startTime(start)
                        .endTime(end)
                        .classRoom(room)
                        .classRoomIdSnapshot(room != null ? room.getId() : null)
                        .classRoomCodeSnapshot(room != null ? room.getCode() : null)
                        .classRoomNameSnapshot(room != null ? room.getName() : null)
                        .createdBy(room != null ? room.getOwner() : null)
                        .status(initialStatus)
                        .build();
                sessionRepository.save(session);
                log.info("Auto-generated session: {} for class {}", session.getName(),
                        room != null ? room.getName() : "N/A");
            }
        }
    }

    public int generateForNextDays(int days) {
        int count = 0;
        LocalDateTime now = LocalDateTime.now(VN_ZONE);
        LocalDate today = now.toLocalDate();
        Long ownerId = scopeService.scopedOwnerIdOrNull();

        for (int i = 0; i < days; i++) {
            LocalDate date = today.plusDays(i);
            DayOfWeek dw = date.getDayOfWeek();

            List<Schedule> schedules = scheduleRepository
                    .findByIsActiveTrueAndDayOfWeek(dw);

            for (Schedule s : schedules) {
                if (ownerId != null) {
                    if (s.getClassRoom() == null || s.getClassRoom().getOwner() == null
                            || !Objects.equals(s.getClassRoom().getOwner().getId(), ownerId)) {
                        continue;
                    }
                }
                if (s.getValidFrom() != null && date.isBefore(s.getValidFrom())) continue;
                if (s.getValidTo() != null && date.isAfter(s.getValidTo())) continue;

                LocalDateTime start = LocalDateTime.of(date, s.getStartTime());
                LocalDateTime end = s.getEndTime() != null ? LocalDateTime.of(date, s.getEndTime()) : null;
                if (end != null && end.isBefore(now)) continue;

                String sessionName = buildSessionName(s, date);
                boolean exists = sessionRepository.findAll().stream().anyMatch(ses ->
                        ses.getName().equals(sessionName)
                                && ses.getClassRoom() != null
                                && s.getClassRoom() != null
                                && Objects.equals(ses.getClassRoom().getId(), s.getClassRoom().getId())
                                && ses.getStartTime() != null
                                && ses.getStartTime().toLocalDate().equals(date)
                );

                if (!exists) {
                    ClassRoom room = s.getClassRoom();
                    AttendanceSession.SessionStatus initialStatus =
                            (!now.isBefore(start) && (end == null || !now.isAfter(end)))
                                    ? AttendanceSession.SessionStatus.OPEN
                                    : AttendanceSession.SessionStatus.PENDING;
                    sessionRepository.save(AttendanceSession.builder()
                            .name(sessionName)
                            .location(s.getLocation())
                            .startTime(start)
                            .endTime(end)
                            .classRoom(room)
                            .classRoomIdSnapshot(room != null ? room.getId() : null)
                            .classRoomCodeSnapshot(room != null ? room.getCode() : null)
                            .classRoomNameSnapshot(room != null ? room.getName() : null)
                            .createdBy(room != null ? room.getOwner() : null)
                            .status(initialStatus)
                            .build());
                    count++;
                }
            }
        }
        return count;
    }

    private ScheduleResponse toDTO(Schedule s) {
        return ScheduleResponse.builder()
                .id(s.getId())
                .name(s.getName())
                .classRoomId(s.getClassRoom() != null ? s.getClassRoom().getId() : null)
                .classRoomName(s.getClassRoom() != null ? s.getClassRoom().getName() : null)
                .dayOfWeek(s.getDayOfWeek())
                .dayOfWeekLabel(s.getDayOfWeek() != null ? DAY_LABELS.get(s.getDayOfWeek()) : null)
                .startTime(s.getStartTime())
                .endTime(s.getEndTime())
                .location(s.getLocation())
                .validFrom(s.getValidFrom())
                .validTo(s.getValidTo())
                .isActive(s.getIsActive())
                .build();
    }

    private Schedule toEntity(ScheduleRequest req) {
        Schedule s = new Schedule();
        updateEntity(s, req);
        return s;
    }

    private void updateEntity(Schedule s, ScheduleRequest req) {
        s.setName(req.getName());
        s.setDayOfWeek(req.getDayOfWeek());
        s.setStartTime(req.getStartTime());
        s.setEndTime(req.getEndTime());
        s.setLocation(req.getLocation());
        s.setValidFrom(req.getValidFrom());
        s.setValidTo(req.getValidTo());
        if (req.getIsActive() != null) s.setIsActive(req.getIsActive());
        if (req.getClassRoomId() != null) {
            s.setClassRoom(classRoomService.findOwnedById(req.getClassRoomId()));
        }
    }

    public Schedule findById(Long id) {
        return scheduleRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lịch id: " + id));
    }

    private void validate(ScheduleRequest r) {
        if (r.getName() == null || r.getName().isBlank())
            throw new RuntimeException("Tên lịch không được để trống!");
        if (r.getDayOfWeek() == null)
            throw new RuntimeException("Ngày trong tuần không được để trống!");
        if (r.getStartTime() == null)
            throw new RuntimeException("Giờ bắt đầu không được để trống!");
        if (r.getEndTime() != null && !r.getEndTime().isAfter(r.getStartTime()))
            throw new RuntimeException("Giờ kết thúc phải sau giờ bắt đầu!");
        if (r.getValidFrom() == null)
            throw new RuntimeException("Ngày bắt đầu hiệu lực không được để trống!");
        if (r.getValidTo() != null && r.getValidFrom() != null
                && r.getValidTo().isBefore(r.getValidFrom()))
            throw new RuntimeException("Ngày kết thúc phải sau ngày bắt đầu!");
    }

    private String buildSessionName(Schedule s, LocalDate date) {
        return s.getName() + " - " + date.format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy"));
    }
}
