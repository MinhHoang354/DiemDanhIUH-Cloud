package face_recognition.dto.request;

import lombok.Data;

import java.time.LocalDate;

@Data
public class SubjectProfileRequest {
    private String fullName;
    private LocalDate dateOfBirth;
    private String phone;
    private String email;
    private String address;
    private String notes;
}
