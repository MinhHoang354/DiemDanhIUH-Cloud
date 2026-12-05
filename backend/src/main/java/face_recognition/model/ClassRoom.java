package face_recognition.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.SQLRestriction;

import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "class_rooms")
@SQLRestriction("is_deleted = false")
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class ClassRoom {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(unique = true, length = 50)
    private String code;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(length = 100)
    private String teacher;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_user_id")
    private User owner;

    @Column(name = "max_students")
    private Integer maxStudents;

    // Legacy one-class relation retained temporarily for safe migration only.
    @OneToMany(mappedBy = "classRoom")
    private List<Subject> subjects;

    @OneToMany(mappedBy = "classRoom")
    private List<ClassEnrollment> enrollments;

    @Column(name = "join_code", unique = true, length = 16)
    private String joinCode;

    @OneToMany(mappedBy = "classRoom")
    private List<AttendanceSession> sessions;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @Builder.Default
    @Column(name = "is_deleted", nullable = false)
    private Boolean isDeleted = false;

    @PrePersist
    public void prePersist() {
        this.createdAt = LocalDateTime.now();
        if (this.isDeleted == null) this.isDeleted = false;
    }
}