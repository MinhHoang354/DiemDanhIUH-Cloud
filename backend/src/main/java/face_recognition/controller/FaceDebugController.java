package face_recognition.controller;
import face_recognition.service.PythonFaceService;
import face_recognition.service.SubjectService;
import face_recognition.model.Subject;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/debug/face")
@RequiredArgsConstructor
public class FaceDebugController {
    private final PythonFaceService pythonFaceService;

    @PostMapping("/recognize")
    public Map recognize(@RequestBody Map<String, Object> body) {
        String image = (String) body.get("image");
        return pythonFaceService.recognize(image);
    }
}
