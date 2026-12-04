package face_recognition.repository;

import face_recognition.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends
        JpaRepository<User, Long>,
        JpaSpecificationExecutor<User> {

    boolean existsByUsername (String username);
    boolean existsByUsernameIgnoreCase(String username);
    List<User> findByRole(User.Role role);

    Optional<User> findByUsername(String username);
    Optional<User> findFirstByUsernameIgnoreCase(String username);
    Optional<User> findFirstByEmailIgnoreCaseOrderByIdAsc(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.username = :username")
    Optional<User> findByUsernameForUpdate(@Param("username") String username);

    boolean existsByEmail(String email);
    boolean existsByEmailIgnoreCase(String email);
}