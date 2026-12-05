package face_recognition.repository;

import face_recognition.model.AttendanceSession;
import face_recognition.model.AttendanceSession.SessionStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface AttendanceSessionRepository extends
        JpaRepository<AttendanceSession, Long>,
        JpaSpecificationExecutor<AttendanceSession> {

    List<AttendanceSession> findByStatus(SessionStatus status);

    boolean existsByClassRoom_IdAndStatus(Long classRoomId, SessionStatus status);

    @Query("SELECT COUNT(r) FROM AttendanceRecord r WHERE r.session.id = :sessionId")
    Integer countRecordsBySessionId(Long sessionId);

    Page<AttendanceSession> findByClassRoom_Id(Long classRoomId, Pageable pageable);

    Page<AttendanceSession> findByClassRoom_IdAndStatusIn(
            Long classRoomId,
            List<AttendanceSession.SessionStatus> statuses,
            Pageable pageable);

    List<AttendanceSession> findByStatusAndEndTimeBefore(SessionStatus status, LocalDateTime time);

    @Query("select distinct s.classRoomIdSnapshot, s.classRoomCodeSnapshot, s.classRoomNameSnapshot " +
            "from AttendanceSession s where s.classRoomIdSnapshot is not null " +
            "order by s.classRoomNameSnapshot, s.classRoomCodeSnapshot")
    List<Object[]> findHistoryClassSnapshots();

    @Query("select distinct s.classRoomIdSnapshot, s.classRoomCodeSnapshot, s.classRoomNameSnapshot " +
            "from AttendanceSession s left join s.classRoom c " +
            "where s.classRoomIdSnapshot is not null " +
            "and (c.owner.id = :ownerId or (c is null and s.createdBy.id = :ownerId)) " +
            "order by s.classRoomNameSnapshot, s.classRoomCodeSnapshot")
    List<Object[]> findHistoryClassSnapshotsByOwnerId(@Param("ownerId") Long ownerId);

    @Modifying
    @Query(value = """
            UPDATE attendance_sessions
            SET class_room_id_snapshot = COALESCE(class_room_id_snapshot, (SELECT c.id FROM class_rooms c WHERE c.id = attendance_sessions.class_room_id)),
                class_room_code_snapshot = COALESCE(class_room_code_snapshot, (SELECT c.code FROM class_rooms c WHERE c.id = attendance_sessions.class_room_id)),
                class_room_name_snapshot = COALESCE(class_room_name_snapshot, (SELECT c.name FROM class_rooms c WHERE c.id = attendance_sessions.class_room_id))
            WHERE class_room_id IS NOT NULL
              AND (class_room_id_snapshot IS NULL
                   OR class_room_code_snapshot IS NULL
                   OR class_room_name_snapshot IS NULL)
            """, nativeQuery = true)
    int backfillClassSnapshots();

    @Modifying
    @Query(value = """
            UPDATE attendance_sessions
            SET class_room_id_snapshot = COALESCE(class_room_id_snapshot, (SELECT c.id FROM class_rooms c WHERE c.id = attendance_sessions.class_room_id)),
                class_room_code_snapshot = COALESCE(class_room_code_snapshot, (SELECT c.code FROM class_rooms c WHERE c.id = attendance_sessions.class_room_id)),
                class_room_name_snapshot = COALESCE(class_room_name_snapshot, (SELECT c.name FROM class_rooms c WHERE c.id = attendance_sessions.class_room_id))
            WHERE class_room_id = :classId
              AND (class_room_id_snapshot IS NULL
                   OR class_room_code_snapshot IS NULL
                   OR class_room_name_snapshot IS NULL)
            """, nativeQuery = true)
    int backfillClassSnapshotsForClassId(@Param("classId") Long classId);


}