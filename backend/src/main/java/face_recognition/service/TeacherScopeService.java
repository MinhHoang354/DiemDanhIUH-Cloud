package face_recognition.service;

import face_recognition.model.AttendanceSession;
import face_recognition.model.ClassRoom;
import face_recognition.model.Schedule;
import face_recognition.model.Subject;
import face_recognition.model.User;
import face_recognition.repository.ClassEnrollmentRepository;
import face_recognition.repository.ClassRoomRepository;
import face_recognition.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class TeacherScopeService {

    private final UserRepository userRepository;
    private final ClassEnrollmentRepository enrollmentRepository;
    private final ClassRoomRepository classRoomRepository;

    public Authentication resolveAuth(Authentication auth) {
        if (auth != null) {
            return auth;
        }
        return SecurityContextHolder.getContext().getAuthentication();
    }

    public User currentUserOrNull(Authentication auth) {
        Authentication effective = resolveAuth(auth);
        if (effective == null || !effective.isAuthenticated()) {
            return null;
        }
        String username = effective.getName();
        if (username == null || username.isBlank() || "anonymousUser".equalsIgnoreCase(username)) {
            return null;
        }
        return userRepository.findFirstByUsernameIgnoreCase(username).orElse(null);
    }

    public boolean isSystemAdmin(User user) {
        return user != null
                && user.getRole() == User.Role.ADMIN
                && "admin".equalsIgnoreCase(user.getUsername());
    }

    public boolean isLecturer(User user) {
        return user != null
                && (user.getRole() == User.Role.ADMIN || user.getRole() == User.Role.TEACHER)
                && !isSystemAdmin(user);
    }

    public boolean isStudent(User user) {
        return user != null && user.getRole() == User.Role.USER;
    }

    /**
     * Returns the lecturer's User ID when the current caller is a non-root lecturer;
     * returns null for root system admin (global visibility) or unauthenticated internal/test calls.
     */
    public Long scopedOwnerIdOrNull(Authentication auth) {
        User user = currentUserOrNull(auth);
        return isLecturer(user) ? user.getId() : null;
    }

    public Long scopedOwnerIdOrNull() {
        return scopedOwnerIdOrNull(null);
    }

    public List<Long> getOwnedClassIds(Long ownerId) {
        if (ownerId == null) {
            return List.of();
        }
        return classRoomRepository.findIdsByOwnerId(ownerId);
    }

    public boolean ownsClass(ClassRoom room, User user) {
        if (user == null || isSystemAdmin(user)) {
            return true;
        }
        if (!isLecturer(user) || room == null) {
            return false;
        }
        return room.getOwner() != null && Objects.equals(room.getOwner().getId(), user.getId());
    }

    public void requireOwnedClass(ClassRoom room, Authentication auth) {
        User user = currentUserOrNull(auth);
        if (!ownsClass(room, user)) {
            throw new RuntimeException("Bạn không có quyền truy cập lớp học này!");
        }
    }

    public void requireOwnedClass(ClassRoom room) {
        requireOwnedClass(room, null);
    }

    public boolean canManageSubject(Subject subject, User user) {
        if (user == null || isSystemAdmin(user)) {
            return true;
        }
        if (!isLecturer(user) || subject == null) {
            return false;
        }
        if (subject.getCreatedBy() != null && Objects.equals(subject.getCreatedBy().getId(), user.getId())) {
            return true;
        }
        return enrollmentRepository.existsActiveInOwnerClasses(subject.getId(), user.getId());
    }

    public void requireManageableSubject(Subject subject, Authentication auth) {
        User user = currentUserOrNull(auth);
        if (!canManageSubject(subject, user)) {
            throw new RuntimeException("Sinh viên này chưa thuộc lớp học nào của bạn!");
        }
    }

    public void requireManageableSubject(Subject subject) {
        requireManageableSubject(subject, null);
    }

    public boolean ownsSession(AttendanceSession session, User user) {
        if (user == null || isSystemAdmin(user)) {
            return true;
        }
        if (!isLecturer(user) || session == null) {
            return false;
        }
        if (session.getClassRoom() != null) {
            return ownsClass(session.getClassRoom(), user);
        }
        return session.getCreatedBy() != null && Objects.equals(session.getCreatedBy().getId(), user.getId());
    }

    public void requireOwnedSession(AttendanceSession session, Authentication auth) {
        User user = currentUserOrNull(auth);
        if (!ownsSession(session, user)) {
            throw new RuntimeException("Bạn không có quyền thao tác buổi điểm danh của lớp khác!");
        }
    }

    public void requireOwnedSession(AttendanceSession session) {
        requireOwnedSession(session, null);
    }

    public boolean ownsSchedule(Schedule schedule, User user) {
        if (user == null || isSystemAdmin(user)) {
            return true;
        }
        if (!isLecturer(user) || schedule == null) {
            return false;
        }
        return ownsClass(schedule.getClassRoom(), user);
    }

    public void requireOwnedSchedule(Schedule schedule, Authentication auth) {
        User user = currentUserOrNull(auth);
        if (!ownsSchedule(schedule, user)) {
            throw new RuntimeException("Bạn không có quyền thao tác lịch học của lớp khác!");
        }
    }

    public void requireOwnedSchedule(Schedule schedule) {
        requireOwnedSchedule(schedule, null);
    }
}
