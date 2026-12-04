package face_recognition.dto;

import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class FaceResultDTO {
    private boolean recognized;
    private String message;
    private Long subjectId;
    private String fullName;
    private String studentCode;
    private String className;
    private List<String> classNames;
    private Double confidence;
    private Integer faceX;
    private Integer faceY;
    private Integer faceW;
    private Integer faceH;
    private String checkedAt;
    private String sessionName;
    private String dateOfBirth;
    private String phone;
    private String email;
    private String username;
    private Integer verificationProgress;
    private Integer verificationRequired;
    private String engineVersion;
    private Double latencyMs;
    private Double livenessScore;
    private Boolean lightingEnhanced;
    private Double centroidDistance;
    private Double prototypeDistance;
}
