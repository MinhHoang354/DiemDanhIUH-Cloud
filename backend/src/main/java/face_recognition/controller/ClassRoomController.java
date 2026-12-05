package face_recognition.controller;

import face_recognition.config.ApiErrorSanitizer;


import face_recognition.dto.request.BulkAddStudentsRequest;
import face_recognition.dto.request.ClassRoomRequest;
import face_recognition.dto.response.ClassMemberCandidateResponse;
import face_recognition.dto.response.ClassMemberResponse;
import face_recognition.dto.response.ClassRoomResponse;
import face_recognition.dto.response.PagedResponse;
import face_recognition.service.ClassEnrollmentService;
import face_recognition.service.ClassRoomService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;


@RestController
@RequestMapping("/api/classes")
@RequiredArgsConstructor
public class ClassRoomController {

    private final ClassRoomService classRoomService;
    private final ClassEnrollmentService classEnrollmentService;

    @GetMapping
    public ResponseEntity<PagedResponse<ClassRoomResponse>> getAll(
            @RequestParam(defaultValue = "")  String search,
            @RequestParam(defaultValue = "0") int    page,
            @RequestParam(defaultValue = "6") int    size) {
        return ResponseEntity.ok(classRoomService.getAll(search, page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(classRoomService.getById(id));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody ClassRoomRequest body) {
        try {
            return ResponseEntity.ok(classRoomService.create(body));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody ClassRoomRequest body) {
        try {
            return ResponseEntity.ok(classRoomService.update(id, body));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PostMapping("/{id}/regenerate-join-code")
    public ResponseEntity<?> regenerateJoinCode(@PathVariable Long id) {
        try { return ResponseEntity.ok(classRoomService.regenerateJoinCode(id)); }
        catch (Exception e) { return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e))); }
    }

    @GetMapping("/{classId}/students")
    public ResponseEntity<PagedResponse<ClassMemberResponse>> getStudents(
            @PathVariable Long classId,
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(classEnrollmentService.getAdminMembers(classId, q, page, size));
    }

    @GetMapping("/{classId}/students/search")
    public ResponseEntity<PagedResponse<ClassMemberCandidateResponse>> searchStudents(
            @PathVariable Long classId,
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ResponseEntity.ok(classEnrollmentService.searchAdminCandidates(classId, q, page, size));
    }

    @PostMapping("/{classId}/students/bulk")
    public ResponseEntity<?> addStudentsBulk(@PathVariable Long classId, @RequestBody BulkAddStudentsRequest body) {
        try {
            return ResponseEntity.ok(classEnrollmentService.adminAddStudentsBulk(
                    classId, body != null ? body.getSubjectIds() : null));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PostMapping("/{classId}/students/{subjectId}")
    public ResponseEntity<?> addStudent(@PathVariable Long classId, @PathVariable Long subjectId) {
        try {
            ClassMemberResponse member = classEnrollmentService.adminAddStudent(classId, subjectId);
            return ResponseEntity.ok(Map.of("message", "Đã thêm sinh viên vào lớp.", "member", member));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @DeleteMapping("/{classId}/students/{subjectId}")
    public ResponseEntity<?> kickStudent(@PathVariable Long classId, @PathVariable Long subjectId) {
        try {
            classEnrollmentService.adminKickStudent(classId, subjectId);
            return ResponseEntity.ok(Map.of("message", "Đã xóa sinh viên khỏi lớp."));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        try {
            classRoomService.delete(id);
            return ResponseEntity.ok(Map.of("message", "Đã xóa lớp học."));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }
}
