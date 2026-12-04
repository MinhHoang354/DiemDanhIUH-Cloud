package face_recognition.config;

import face_recognition.model.User;
import face_recognition.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.stereotype.Component;
import java.util.Objects;

@Component
@RequiredArgsConstructor
public class FaceStompAuthInterceptor implements ChannelInterceptor {
    private final JwtUtil jwt;
    private final UserRepository users;
    private final UserDetailsService userDetails;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor h = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (h == null || h.getCommand() == null) return message;
        StompCommand cmd = h.getCommand();
        if (cmd == StompCommand.CONNECT) {
            String header = h.getFirstNativeHeader("Authorization");
            if (header == null || !header.startsWith("Bearer "))
                throw new AccessDeniedException("STOMP: thiếu token đăng nhập.");
            String token = header.substring(7);
            try {
                if (!jwt.validateToken(token)) throw new AccessDeniedException("STOMP: token không hợp lệ.");
                String username = jwt.extractUsername(token);
                Long version = jwt.extractSessionVersion(token);
                if (username == null || username.isBlank() || version == null)
                    throw new AccessDeniedException("STOMP: phiên không hợp lệ.");
                User user = users.findByUsername(username)
                        .orElseThrow(() -> new AccessDeniedException("STOMP: không tìm thấy tài khoản."));
                if (Boolean.TRUE.equals(user.getIsLocked()) ||
                    !Objects.equals(version, user.getSessionVersion() == null ? 0L : user.getSessionVersion()))
                    throw new AccessDeniedException("STOMP: phiên đã bị thu hồi.");
                UserDetails details = userDetails.loadUserByUsername(username);
                h.setUser(new UsernamePasswordAuthenticationToken(details, null, details.getAuthorities()));
            } catch (AccessDeniedException ex) {
                throw ex;
            } catch (RuntimeException ex) {
                throw new AccessDeniedException("STOMP: không thể xác thực phiên.");
            }
        } else if (cmd == StompCommand.SEND || cmd == StompCommand.SUBSCRIBE) {
            if (h.getUser() == null || h.getUser().getName() == null || h.getUser().getName().isBlank())
                throw new AccessDeniedException("STOMP: cần đăng nhập.");
            String destination = h.getDestination();
            if (cmd == StompCommand.SUBSCRIBE) {
                if (destination == null || !(
                    destination.equals("/user/queue/face/result") ||
                    destination.equals("/user/queue/face/scan-result")))
                    throw new AccessDeniedException("STOMP: không cho đăng ký kênh công khai.");
            } else if (!"/app/face/scan".equals(destination) && !"/app/face/stream".equals(destination)) {
                throw new AccessDeniedException("STOMP: điểm gửi không hợp lệ.");
            }
        }
        return message;
    }
}
