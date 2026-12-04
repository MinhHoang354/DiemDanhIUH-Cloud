package face_recognition.dto.response;

public record FaceScanStatusResponse(
        String status,
        Integer processed,
        Integer total,
        Integer duplicatePairs,
        String message
) {
    public static FaceScanStatusResponse idle() {
        return new FaceScanStatusResponse("IDLE", 0, 0, 0, "Chưa quét dữ liệu khuôn mặt.");
    }
}

