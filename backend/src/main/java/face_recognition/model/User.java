package face_recognition.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.SQLRestriction;

import java.time.LocalDateTime;

@Entity
@Table(name = "users")
@SQLRestriction("is_deleted = false")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 50)
    private String username;

    @Column(nullable = false)
    private String password;

    @Column(length = 100)
    private String email;

    @Column(name = "full_name", length = 100)
    private String fullName;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private Role role = Role.USER;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    public void prePersist() {
        this.createdAt = LocalDateTime.now();
        if (this.sessionVersion == null) {
            this.sessionVersion = 0L;
        }
    }

    public enum Role {
        ADMIN, USER, TEACHER
    }

    @Column(nullable = false)
    private Boolean isLocked = false;

    @Column(name = "session_version", nullable = false, columnDefinition = "BIGINT DEFAULT 0")
    private Long sessionVersion = 0L;


    @OneToOne(mappedBy = "linkedUser")
    private Subject subject;

    @Column(name = "is_deleted", nullable = false)
    private Boolean isDeleted = false;
}