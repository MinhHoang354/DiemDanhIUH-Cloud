package face_recognition.repository;

import face_recognition.model.ClassRoom;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.stereotype.Repository;

@Repository
public interface ClassRoomRepository extends
        JpaRepository<ClassRoom, Long>,
        JpaSpecificationExecutor<ClassRoom> {

    @Query(value = "select count(*) from class_rooms where lower(code) = lower(:code)", nativeQuery = true)
    long countByCodeIncludingDeleted(@Param("code") String code);

    @Query(value = "select count(*) from class_rooms where lower(code) = lower(:code) and id <> :excludeId", nativeQuery = true)
    long countByCodeIncludingDeletedExcludingId(@Param("code") String code, @Param("excludeId") Long excludeId);

    @Query(value = "select count(*) from class_rooms where join_code = :joinCode", nativeQuery = true)
    long countByJoinCodeIncludingDeleted(@Param("joinCode") String joinCode);

    Optional<ClassRoom> findByCodeIgnoreCase(String code);

    Optional<ClassRoom> findByJoinCodeIgnoreCase(String joinCode);

    @Query("select c.id from ClassRoom c where c.owner.id = :ownerId")
    java.util.List<Long> findIdsByOwnerId(@Param("ownerId") Long ownerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ClassRoom c where c.id = :id")
    Optional<ClassRoom> findByIdForUpdate(@Param("id") Long id);
}