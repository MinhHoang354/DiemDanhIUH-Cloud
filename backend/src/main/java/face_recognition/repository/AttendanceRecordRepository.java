package face_recognition.repository;

import face_recognition.model.AttendanceRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface AttendanceRecordRepository extends
        JpaRepository<AttendanceRecord, Long>,
        JpaSpecificationExecutor<AttendanceRecord> {

    List<AttendanceRecord> findBySession_StartTimeBetween(LocalDateTime start, LocalDateTime end);

    List<AttendanceRecord> findBySubject_IdAndSession_IdIn(Long subjectId, List<Long> sessionIds);

    @Query("SELECT COUNT(r) FROM AttendanceRecord r WHERE r.session.id = :sessionId")
    Integer countRecordsBySessionId(@Param("sessionId") Long sessionId);

    @Query("SELECT COUNT(r) FROM AttendanceRecord r WHERE r.session.id = :sessionId AND r.status IN ('PRESENT', 'LATE')")
    Integer countPresentOrLateBySessionId(@Param("sessionId") Long sessionId);

    @Query("SELECT r FROM AttendanceRecord r JOIN FETCH r.subject s LEFT JOIN FETCH s.linkedUser WHERE r.session.id = :sessionId")
    List<AttendanceRecord> findBySessionIdWithSubject(@Param("sessionId") Long sessionId);

    Optional<AttendanceRecord> findBySessionIdAndSubjectId(Long sessionId, Long subjectId);
    long deleteBySession_Id(Long sessionId);

    @Query("select count(a) from AttendanceRecord a " +
            "where a.subject.id = :subjectId and a.status = 'ABSENT' " +
            "and a.checkedAt >= :from")
    long countAbsences(@Param("subjectId") Long subjectId,
                       @Param("from") LocalDateTime from);

    @Query("select a.subject.id, count(a) from AttendanceRecord a " +
            "where a.status = 'ABSENT' " +
            "group by a.subject.id having count(a) >= :threshold")
    List<Object[]> findSubjectIdsWithAbsencesAtLeast(@Param("threshold") long threshold);

    @Query("select a.subject.id, count(a) from AttendanceRecord a " +
            "where a.status = 'ABSENT' and a.checkedAt >= :from " +
            "group by a.subject.id having count(a) >= :threshold")
    List<Object[]> findSubjectIdsWithAbsencesAtLeast(@Param("threshold") long threshold,
                                                     @Param("from") LocalDateTime from);


    @Query("SELECT r.subject.id FROM AttendanceRecord r WHERE r.session.id = :sessionId")
    List<Long> findSubjectIdsBySessionId(@Param("sessionId") Long sessionId);

    @Query("SELECT r FROM AttendanceRecord r JOIN r.session s LEFT JOIN s.classRoom c " +
            "WHERE s.startTime BETWEEN :start AND :end " +
            "AND (c.owner.id = :ownerId OR (c IS NULL AND s.createdBy.id = :ownerId))")
    List<AttendanceRecord> findBySessionStartTimeBetweenAndOwnerId(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end,
            @Param("ownerId") Long ownerId);

    @Query("SELECT r FROM AttendanceRecord r JOIN r.session s LEFT JOIN s.classRoom c " +
            "WHERE c.owner.id = :ownerId OR (c IS NULL AND s.createdBy.id = :ownerId)")
    List<AttendanceRecord> findAllByOwnerId(@Param("ownerId") Long ownerId);

    @Query("SELECT r FROM AttendanceRecord r JOIN r.session s LEFT JOIN s.classRoom c " +
            "WHERE c.owner.id = :ownerId OR (c IS NULL AND s.createdBy.id = :ownerId) " +
            "ORDER BY r.checkedAt DESC")
    List<AttendanceRecord> findRecentByOwnerId(
            @Param("ownerId") Long ownerId,
            org.springframework.data.domain.Pageable pageable);

    @Query("select a.subject.id, count(a) from AttendanceRecord a " +
            "join a.session s left join s.classRoom c " +
            "where a.status = 'ABSENT' " +
            "and (c.owner.id = :ownerId or (c is null and s.createdBy.id = :ownerId)) " +
            "group by a.subject.id having count(a) >= :threshold")
    List<Object[]> findSubjectIdsWithAbsencesAtLeastByOwnerId(
            @Param("threshold") long threshold,
            @Param("ownerId") Long ownerId);
}