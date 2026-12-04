package face_recognition.service;

import face_recognition.config.JwtUtil;
import face_recognition.dto.*;
import face_recognition.dto.request.RegisterRequest;
import face_recognition.dto.response.AuthResponse;
import face_recognition.dto.response.UserProfileResponse;
import face_recognition.model.User;
import face_recognition.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    @Transactional
    public AuthResponse login(AuthRequest request) {
        String identifier = request == null || request.getUsername() == null
                ? ""
                : request.getUsername().trim();
        if (identifier.isEmpty()) {
            throw new RuntimeException("Vui lòng nhập tên đăng nhập hoặc email!");
        }
        String rawPassword = request.getPassword() == null ? "" : request.getPassword();
        if (rawPassword.isEmpty()) {
            throw new RuntimeException("Vui lòng nhập mật khẩu!");
        }

        User user = userRepository.findFirstByUsernameIgnoreCase(identifier)
                .or(() -> identifier.contains("@")
                        ? userRepository.findFirstByEmailIgnoreCaseOrderByIdAsc(identifier)
                        : java.util.Optional.empty())
                .orElseThrow(() -> new RuntimeException("Tên đăng nhập không tồn tại!"));

        if (Boolean.TRUE.equals(user.getIsLocked())) {
            throw new RuntimeException("Tài khoản đã bị khóa. Liên hệ quản trị viên!");
        }

        if (!passwordEncoder.matches(rawPassword, user.getPassword())) {
            throw new RuntimeException("Mật khẩu không đúng!");
        }

        long sessionVersion = user.getSessionVersion() == null ? 0L : user.getSessionVersion();
        if (user.getSessionVersion() == null) {
            user.setSessionVersion(sessionVersion);
            userRepository.save(user);
        }

        String token = jwtUtil.generateToken(user.getUsername(), sessionVersion);
        return new AuthResponse(token, user.getUsername(), user.getFullName(), user.getRole().name(), user.getEmail());
    }



    public UserProfileResponse getProfile(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy người dùng!"));

        UserProfileResponse profile = new UserProfileResponse();
        profile.setId(user.getId());
        profile.setUsername(user.getUsername());
        profile.setFullName(user.getFullName());
        profile.setEmail(user.getEmail());
        profile.setRole(user.getRole().name());
        return profile;
    }


}