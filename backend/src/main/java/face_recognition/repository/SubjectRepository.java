package face_recognition.repository;

import face_recognition.model.Subject;
import face_recognition.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Repository;

@Repository
public interface SubjectRepository extends
        JpaRepository<Subject, Long>,
        JpaSpecificationExecutor<Subject> {


    @org.springframework.data.jpa.repository.Query(
            value = "SELECT MAX(face_label) FROM subjects",
            nativeQuery = true
    )
    Integer findMaxFaceLabelIncludingDeleted();

    List<Subject> findByLinkedUserIsNullAndIsDeletedFalse();

    @Query("SELECT COUNT(s) FROM Subject s WHERE s.isTrained = true")
    long countTrained();

    @Query("SELECT COUNT(DISTINCT s.id) FROM Subject s LEFT JOIN s.enrollments e LEFT JOIN e.classRoom c " +
            "WHERE s.isTrained = true AND (s.createdBy.id = :ownerId OR " +
            "(e.status = face_recognition.model.EnrollmentStatus.ACTIVE AND c.owner.id = :ownerId))")
    long countTrainedByOwnerId(@org.springframework.data.repository.query.Param("ownerId") Long ownerId);

    @Query("SELECT DISTINCT s FROM Subject s LEFT JOIN s.enrollments e LEFT JOIN e.classRoom c " +
            "WHERE s.createdBy.id = :ownerId OR " +
            "(e.status = face_recognition.model.EnrollmentStatus.ACTIVE AND c.owner.id = :ownerId)")
    List<Subject> findAllScopedByOwnerId(@org.springframework.data.repository.query.Param("ownerId") Long ownerId);

    boolean existsByStudentCode(String studentCode);

    boolean existsByStudentCodeAndIdNot(String studentCode, Long id);

    Optional<Subject> findByLinkedUser_Id(Long userId);

    Optional<Subject> findByLinkedUser_Username(String username);

    Optional<Subject> findByFaceLabel(Integer faceLabel);

    @Query(value = "select s from Subject s left join fetch s.linkedUser u where (u is null or u.role = :role) and " +
            "(:q = '' or lower(s.studentCode) like lower(concat('%', :q, '%')) " +
            "or lower(s.fullName) like lower(concat('%', :q, '%')) " +
            "or (u is not null and lower(u.username) like lower(concat('%', :q, '%'))))",
            countQuery = "select count(s) from Subject s left join s.linkedUser u where (u is null or u.role = :role) and " +
            "(:q = '' or lower(s.studentCode) like lower(concat('%', :q, '%')) " +
            "or lower(s.fullName) like lower(concat('%', :q, '%')) " +
            "or (u is not null and lower(u.username) like lower(concat('%', :q, '%'))))" )
    Page<Subject> searchAdminClassCandidates(@org.springframework.data.repository.query.Param("q") String q,
                                             @org.springframework.data.repository.query.Param("role") User.Role role,
                                             Pageable pageable);

    long countByClassRoomId(Long classRoomId);

    @Query("SELECT MAX(s.faceLabel) FROM Subject s")
    Integer findMaxFaceLabel();

    @Query("SELECT s.faceLabel FROM Subject s")
    List<Integer> findAllFaceLabels();

    Optional<Subject> findByLinkedUserId(Long userId);
    List<Subject> findByClassRoomId(Long classRoomId);
}
