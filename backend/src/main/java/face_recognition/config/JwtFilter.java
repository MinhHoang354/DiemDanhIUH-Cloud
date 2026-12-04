package face_recognition.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import face_recognition.dto.response.AuthErrorResponse;
import face_recognition.model.User;
import face_recognition.repository.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Objects;

@Component
public class JwtFilter extends OncePerRequestFilter {

    private static final String SESSION_REPLACED = "SESSION_REPLACED";
    private static final String ACCOUNT_INVALIDATED = "ACCOUNT_INVALIDATED";
    private static final String INVALID_TOKEN = "INVALID_TOKEN";

    private final JwtUtil jwtUtil;
    private final UserDetailsService userDetailsService;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    public JwtFilter(JwtUtil jwtUtil,
                     UserDetailsService userDetailsService,
                     UserRepository userRepository,
                     ObjectMapper objectMapper) {
        this.jwtUtil = jwtUtil;
        this.userDetailsService = userDetailsService;
        this.userRepository = userRepository;
        this.objectMapper = objectMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        if ("/".equals(path) || "/health".equals(path) || "/api/health".equals(path)) {
            return true;
        }
        if ("/api/auth/login".equals(path)
                || "/api/auth/register".equals(path)
                || "/api/auth/register-teacher".equals(path)) {
            return true;
        }
        if (path.startsWith("/api/subject-link/") || path.startsWith("/api/password-reset/")) {
            return true;
        }
        if ("/api/users/register".equals(path) || "/api/users/register-teacher".equals(path)) {
            return true;
        }
        return false;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain)
            throws ServletException, IOException {

        String header = request.getHeader("Authorization");

        if (header == null || !header.startsWith("Bearer ")) {
            chain.doFilter(request, response);
            return;
        }

        String token = header.substring(7);
        if (!jwtUtil.validateToken(token)) {
            writeUnauthorized(response, INVALID_TOKEN,
                    "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
            return;
        }

        String username;
        Long tokenSessionVersion;
        try {
            username = jwtUtil.extractUsername(token);
            tokenSessionVersion = jwtUtil.extractSessionVersion(token);
        } catch (RuntimeException ex) {
            writeUnauthorized(response, INVALID_TOKEN,
                    "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
            return;
        }

        if (username == null || username.isBlank() || tokenSessionVersion == null) {
            writeUnauthorized(response, INVALID_TOKEN,
                    "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.");
            return;
        }

        User user = userRepository.findByUsername(username).orElse(null);
        if (user == null || Boolean.TRUE.equals(user.getIsLocked())) {
            writeUnauthorized(response, ACCOUNT_INVALIDATED,
                    "Tài khoản của bạn không còn tồn tại hoặc đã bị vô hiệu hóa.");
            return;
        }

        Long currentSessionVersion = user.getSessionVersion() == null ? 0L : user.getSessionVersion();
        if (!Objects.equals(tokenSessionVersion, currentSessionVersion)) {
            writeUnauthorized(response, SESSION_REPLACED,
                    "Tài khoản đã được đăng nhập trên thiết bị khác.");
            return;
        }

        UserDetails userDetails = userDetailsService.loadUserByUsername(username);
        UsernamePasswordAuthenticationToken auth =
                new UsernamePasswordAuthenticationToken(
                        userDetails, null, userDetails.getAuthorities()
                );
        SecurityContextHolder.getContext().setAuthentication(auth);
        chain.doFilter(request, response);
    }

    private void writeUnauthorized(HttpServletResponse response,
                                   String code,
                                   String message) throws IOException {
        SecurityContextHolder.clearContext();
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        objectMapper.writeValue(response.getWriter(), new AuthErrorResponse(code, message));
    }
}
