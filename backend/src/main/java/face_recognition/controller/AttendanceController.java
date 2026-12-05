package face_recognition.controller;

import face_recognition.config.ApiErrorSanitizer;

import face_recognition.dto.request.ExcuseAttendanceRequest;
import face_recognition.dto.request.ManualAttendanceRequest;
import face_recognition.dto.response.PagedResponse;
import face_recognition.dto.request.AttendanceHistoryFilter;
import face_recognition.dto.response.AttendanceHistoryResponse;
import face_recognition.dto.response.HistoryClassOptionResponse;
import face_recognition.service.AttendanceService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/attendance")
@RequiredArgsConstructor
public class AttendanceController {

    private final AttendanceService attendanceService;

    @GetMapping("/history/classes")
    public ResponseEntity<List<HistoryClassOptionResponse>> getHistoryClasses() {
        return ResponseEntity.ok(attendanceService.getHistoryClassOptions());
    }


    @PostMapping("/cancel-excuse")
    public ResponseEntity<?> cancelExcused(@RequestBody ExcuseAttendanceRequest request) {
        try {
            attendanceService.cancelExcused(request.getSessionId(), request.getSubjectId());
            return ResponseEntity.ok(Map.of("message", "Đã bỏ gán có phép, chuyển về vắng mặt!"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PostMapping("/manual")
    public ResponseEntity<?> markManual(@RequestBody ManualAttendanceRequest request) {
        try {
            attendanceService.markManual(
                    request.getSessionId(), request.getSubjectId(), request.getStatus(), request.getNote());
            return ResponseEntity.ok(Map.of("message", "Đã cập nhật trạng thái điểm danh!"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @PostMapping("/excuse")
    public ResponseEntity<?> markExcused(@RequestBody ExcuseAttendanceRequest request) {
        try {
            attendanceService.markExcused(
                    request.getSessionId(), request.getSubjectId(), request.getReason());
            return ResponseEntity.ok(Map.of("message", "Đã gán có phép thành công!"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @GetMapping("/history/stats")
    public ResponseEntity<?> getHistoryStats(
            @RequestParam(required = false) Long    subjectId,
            @RequestParam(required = false) Long    classId,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {
        try {
            AttendanceHistoryFilter filter = new AttendanceHistoryFilter();
            filter.setSubjectId(subjectId);
            filter.setClassId(classId);
            filter.setMonth(month);
            filter.setYear(year);

            return ResponseEntity.ok(attendanceService.getHistoryStats(filter));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @GetMapping("/history")
    public ResponseEntity<?> getHistory(
            @RequestParam(required = false) Long    subjectId,
            @RequestParam(required = false) Long    classId,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) String  search,
            @RequestParam(required = false) String  status,
            @RequestParam(defaultValue = "0")  int page,
            @RequestParam(defaultValue = "10") int size) {
        try {
            AttendanceHistoryFilter filter = new AttendanceHistoryFilter();
            filter.setSubjectId(subjectId);
            filter.setClassId(classId);
            filter.setMonth(month);
            filter.setYear(year);
            filter.setSearch(search);
            filter.setStatus(status);

            return ResponseEntity.ok(attendanceService.getHistory(filter, page, size));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }

    @GetMapping("/history/export")
    public ResponseEntity<?> exportExcel(
            @RequestParam(required = false) Long    subjectId,
            @RequestParam(required = false) Long    classId,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {
        try {
            AttendanceHistoryFilter filter = new AttendanceHistoryFilter();
            filter.setSubjectId(subjectId);
            filter.setClassId(classId);
            filter.setMonth(month);
            filter.setYear(year);

            byte[] data     = attendanceService.exportExcel(filter);
            String filename = "lichsu_diemdanh_"
                    + (subjectId != null ? subjectId : ("lop" + classId))
                    + (month != null ? "_T" + month : "")
                    + (year  != null ? "_" + year   : "") + ".xlsx";

            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + filename)
                    .contentType(MediaType.parseMediaType(
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(data);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", ApiErrorSanitizer.friendlyMessage(e)));
        }
    }
}
