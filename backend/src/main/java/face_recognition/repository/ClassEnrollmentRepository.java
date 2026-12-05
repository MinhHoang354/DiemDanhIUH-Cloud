package face_recognition.repository;

import face_recognition.model.ClassEnrollment;
import face_recognition.model.EnrollmentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface ClassEnrollmentRepository extends JpaRepository<ClassEnrollment, Long> {
    boolean existsBySubject_IdAndClassRoom_Id(Long subjectId, Long classRoomId);
    boolean existsBySubject_IdAndClassRoom_IdAndStatus(Long subjectId, Long classRoomId, EnrollmentStatus status);
    long countByClassRoom_IdAndStatus(Long classRoomId, EnrollmentStatus status);

    @Query("select count(e) from ClassEnrollment e join e.subject s where e.classRoom.id = :classId and e.status = :status")
    long countVisibleActiveMembersByClassId(@Param("classId") Long classId, @Param("status") EnrollmentStatus status);
    long countByClassRoom_Id(Long classRoomId);
    List<ClassEnrollment> findBySubject_IdAndStatus(Long subjectId, EnrollmentStatus status);

    @Query("select e from ClassEnrollment e join fetch e.classRoom where e.subject.id = :subjectId and e.status = face_recognition.model.EnrollmentStatus.ACTIVE")
    List<ClassEnrollment> findActiveWithClassRoomBySubjectId(@Param("subjectId") Long subjectId);
    List<ClassEnrollment> findByClassRoom_IdAndStatus(Long classRoomId, EnrollmentStatus status);
    Optional<ClassEnrollment> findFirstBySubject_IdAndClassRoom_IdAndStatus(Long subjectId, Long classRoomId, EnrollmentStatus status);

    @Query(value = "select e from ClassEnrollment e join fetch e.subject s left join fetch s.linkedUser where e.classRoom.id = :classId and e.status = :status",
            countQuery = "select count(e) from ClassEnrollment e join e.subject s where e.classRoom.id = :classId and e.status = :status")
    Page<ClassEnrollment> findActiveMembersByClassId(@Param("classId") Long classId, @Param("status") EnrollmentStatus status, Pageable pageable);

    @Query(value = "select e from ClassEnrollment e join fetch e.subject s left join fetch s.linkedUser u " +
            "where e.classRoom.id = :classId and e.status = :status and " +
            "(:q = '' or lower(s.fullName) like lower(concat('%', :q, '%')) " +
            "or lower(s.studentCode) like lower(concat('%', :q, '%')) " +
            "or (u is not null and lower(u.username) like lower(concat('%', :q, '%'))))",
            countQuery = "select count(e) from ClassEnrollment e join e.subject s left join s.linkedUser u " +
            "where e.classRoom.id = :classId and e.status = :status and " +
            "(:q = '' or lower(s.fullName) like lower(concat('%', :q, '%')) " +
            "or lower(s.studentCode) like lower(concat('%', :q, '%')) " +
            "or (u is not null and lower(u.username) like lower(concat('%', :q, '%'))))")
    Page<ClassEnrollment> searchActiveMembersByClassId(@Param("classId") Long classId,
                                                       @Param("status") EnrollmentStatus status,
                                                       @Param("q") String q,
                                                       Pageable pageable);

    @Query("select e from ClassEnrollment e join fetch e.subject s left join fetch s.linkedUser where e.classRoom.id = :classId and e.status = :status")
    List<ClassEnrollment> findAllActiveMembersWithSubject(@Param("classId") Long classId, @Param("status") EnrollmentStatus status);

    @Query("select e.subject.id from ClassEnrollment e where e.classRoom.id = :classId and e.status = :status")
    List<Long> findActiveSubjectIdsByClassId(@Param("classId") Long classId, @Param("status") EnrollmentStatus status);

    @Query("select e from ClassEnrollment e where e.classRoom.id = :classId and e.joinedAt <= :at and (e.leftAt is null or e.leftAt >= :at)")
    List<ClassEnrollment> findEnrolledAt(@Param("classId") Long classId, @Param("at") LocalDateTime at);


    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update ClassEnrollment e set e.status = :leftStatus, e.leftAt = :leftAt where e.subject.id = :subjectId and e.status = :activeStatus")
    int markActiveAsLeftForSubject(@Param("subjectId") Long subjectId,
                                   @Param("activeStatus") EnrollmentStatus activeStatus,
                                   @Param("leftStatus") EnrollmentStatus leftStatus,
                                   @Param("leftAt") LocalDateTime leftAt);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = "UPDATE class_enrollments " +
            "SET status = 'LEFT', left_at = COALESCE(left_at, CURRENT_TIMESTAMP) " +
            "WHERE status = 'ACTIVE' " +
            "AND EXISTS (SELECT 1 FROM subjects s WHERE s.id = class_enrollments.subject_id AND s.is_deleted = true)", nativeQuery = true)
    int markDeletedSubjectEnrollmentsLeft();

    @Modifying
    @Query("update ClassEnrollment e set e.status = :leftStatus, e.leftAt = :leftAt where e.classRoom.id = :classId and e.status = :activeStatus")
    int markActiveAsLeft(@Param("classId") Long classId,
                         @Param("activeStatus") EnrollmentStatus activeStatus,
                         @Param("leftStatus") EnrollmentStatus leftStatus,
                         @Param("leftAt") LocalDateTime leftAt);

    @Query("select count(e) > 0 from ClassEnrollment e " +
            "where e.subject.id = :subjectId and e.status = face_recognition.model.EnrollmentStatus.ACTIVE " +
            "and e.classRoom.owner.id = :ownerId")
    boolean existsActiveInOwnerClasses(@Param("subjectId") Long subjectId, @Param("ownerId") Long ownerId);

    @Query("select count(e) > 0 from ClassEnrollment e " +
            "where e.subject.id = :subjectId and e.status = face_recognition.model.EnrollmentStatus.ACTIVE " +
            "and (e.classRoom.owner is null or e.classRoom.owner.id <> :ownerId)")
    boolean existsActiveOutsideOwnerClasses(@Param("subjectId") Long subjectId, @Param("ownerId") Long ownerId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update ClassEnrollment e set e.status = :leftStatus, e.leftAt = :leftAt " +
            "where e.subject.id = :subjectId and e.status = :activeStatus " +
            "and e.classRoom.id in (select c.id from ClassRoom c where c.owner.id = :ownerId)")
    int markActiveAsLeftForSubjectAndOwner(@Param("subjectId") Long subjectId,
                                           @Param("ownerId") Long ownerId,
                                           @Param("activeStatus") EnrollmentStatus activeStatus,
                                           @Param("leftStatus") EnrollmentStatus leftStatus,
                                           @Param("leftAt") LocalDateTime leftAt);
}
