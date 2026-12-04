package face_recognition.service;

import org.springframework.stereotype.Service;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Quy tắc xác nhận nhiều khung hình do nhóm triển khai, độc lập model FaceNet.
 * Không coi thay đổi khung hình là bằng chứng chống ảnh/video giả mạo.
 */
@Service
public class AttendanceConsensusService {
    private static final int REQUIRED_FRAMES = 3;
    private static final Duration MIN_INTERVAL = Duration.ofMillis(350);
    private static final Duration MAX_WINDOW = Duration.ofSeconds(9);
    private static final int MAX_STATES = 500;
    // Ngưỡng thử nghiệm, cần hiệu chỉnh bằng tập test độc lập đa danh tính.
    private static final double MAX_DISTANCE_SPREAD = 0.12;
    private final Clock clock;
    private final Map<String, State> states = new HashMap<>();

    private static class State {
        final long subjectId;
        final long sessionId;
        final Instant first;
        Instant last;
        final Set<String> hashes = new HashSet<>();
        int count;
        double sumDistance;
        double minDistance = Double.POSITIVE_INFINITY;
        double maxDistance = 0;

        State(long subjectId, long sessionId, Instant now) {
            this.subjectId = subjectId;
            this.sessionId = sessionId;
            this.first = now;
            this.last = now;
        }
    }

    public record Result(boolean confirmed, int progress, int required,
                         String code, double averageDistance) {}

    public AttendanceConsensusService() {
        this(Clock.systemUTC());
    }

    AttendanceConsensusService(Clock clock) {
        this.clock = clock;
    }

    public synchronized Result accept(String username, long subjectId, long sessionId,
                                       String base64Frame, double distance) {
        if (username == null || username.isBlank() || base64Frame == null || base64Frame.isBlank()
                || !Double.isFinite(distance) || distance < 0 || distance > 0.25) {
            clear(username);
            return new Result(false, 0, REQUIRED_FRAMES, "INVALID", 0);
        }
        Instant now = clock.instant();
        // TTL và giới hạn số phiên để tránh giữ state vô hạn.
        states.entrySet().removeIf(e -> Duration.between(e.getValue().first, now).compareTo(MAX_WINDOW) > 0);
        if (states.size() >= MAX_STATES && !states.containsKey(username)) {
            return new Result(false, 0, REQUIRED_FRAMES, "BUSY", 0);
        }

        State state = states.get(username);
        if (state == null || state.subjectId != subjectId || state.sessionId != sessionId) {
            state = new State(subjectId, sessionId, now);
            states.put(username, state);
        }
        String digest = sha256(base64Frame);
        if (state.hashes.contains(digest)) {
            return new Result(false, state.count, REQUIRED_FRAMES, "REPLAY", state.count > 0 ? state.sumDistance / state.count : 0);
        }
        if (state.count > 0 && Duration.between(state.last, now).compareTo(MIN_INTERVAL) < 0) {
            return new Result(false, state.count, REQUIRED_FRAMES, "TOO_FAST", state.sumDistance / state.count);
        }
        state.hashes.add(digest);
        state.last = now;
        state.count++;
        state.sumDistance += distance;
        state.minDistance = Math.min(state.minDistance, distance);
        state.maxDistance = Math.max(state.maxDistance, distance);
        double average = state.sumDistance / state.count;
        if (state.count < REQUIRED_FRAMES) {
            return new Result(false, state.count, REQUIRED_FRAMES, "PENDING", average);
        }
        states.remove(username);
        if (state.maxDistance - state.minDistance > MAX_DISTANCE_SPREAD)
            return new Result(false, 0, REQUIRED_FRAMES, "UNSTABLE", average);
        return new Result(true, REQUIRED_FRAMES, REQUIRED_FRAMES, "CONFIRMED", average);
    }

    public synchronized void clear(String username) {
        if (username != null) states.remove(username);
    }

    private String sha256(String data) {
        try {
            byte[] bytes = MessageDigest.getInstance("SHA-256").digest(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(bytes);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable", ex);
        }
    }
}
