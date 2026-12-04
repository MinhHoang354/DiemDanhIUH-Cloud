package face_recognition.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "face_duplicate_alerts", uniqueConstraints = @UniqueConstraint(
        name = "uk_face_duplicate_subject_pair",
        columnNames = {"request_subject_id", "owner_subject_id"}
))
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class FaceDuplicateAlert {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "request_subject_id", nullable = false)
    private Subject requestSubject;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_subject_id", nullable = false)
    private Subject ownerSubject;

    @Column(name = "owner_full_name_snapshot", length = 100)
    private String ownerFullNameSnapshot;

    @Column(name = "owner_subject_id_snapshot")
    private Long ownerSubjectIdSnapshot;

    @Column(name = "owner_student_code_snapshot", length = 100)
    private String ownerStudentCodeSnapshot;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private FaceDuplicateAlertStatus status;

    @Column(name = "best_distance", nullable = false)
    private Double bestDistance;

    @Column(name = "matched_images", nullable = false)
    private Integer matchedImages;

    @Column(name = "first_detected_at", nullable = false, updatable = false)
    private LocalDateTime firstDetectedAt;

    @Column(name = "last_detected_at", nullable = false)
    private LocalDateTime lastDetectedAt;
}
