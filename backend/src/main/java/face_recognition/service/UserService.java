package face_recognition.service;

import face_recognition.dto.request.*;
import face_recognition.dto.response.*;
import face_recognition.model.*;
import face_recognition.repository.*;
import face_recognition.specification.UserSpecification;
import face_recognition.validation.UsernamePolicy;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UserService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final SubjectRepository subjectRepository;
    private final SubjectLinkService subjectLinkService;
    private final FaceDataService faceDataService;
    private final UsernamePolicy usernamePolicy;

    @org.springframework.beans.factory.annotation.Value("${app.teacher-register-code:}")
    private String teacherRegisterCode;

    public UserResponse changeEmail(String currentUsername, String newEmail) {
        throw new RuntimeException("Sinh viên không được tự chỉnh sửa email. Vui lòng liên hệ quản trị viên.");
    }

    public UserResponse changeUsername(String currentUsername, String newUsername) {
        throw new RuntimeException("Sinh viên không được tự chỉnh sửa tên đăng nhập. Vui lòng liên hệ quản trị viên.");
    }

    @Transactional
    public void changePassword(String username, ChangePasswordRequest request) {
        User user=userRepository.findByUsername(username).orElseThrow(() -> new RuntimeException("User không tồn tại!"));
        if (request.getOldPassword()==null || request.getOldPassword().isBlank()) throw new RuntimeException("Vui lòng nhập mật khẩu hiện tại!");
        if (!passwordEncoder.matches(request.getOldPassword(),user.getPassword())) throw new RuntimeException("Mật khẩu hiện tại không đúng!");
        if (request.getNewPassword()==null || request.getNewPassword().length()<6) throw new RuntimeException("Mật khẩu mới phải ít nhất 6 ký tự!");
        if (!request.getNewPassword().equals(request.getConfirmPassword())) throw new RuntimeException("Xác nhận mật khẩu không khớp!");
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        user.setSessionVersion((user.getSessionVersion()==null?0L:user.getSessionVersion())+1L);
        userRepository.save(user);
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        String username=usernamePolicy.normalizeAndValidate(request.getUsername());
        if (request.getPassword()==null || request.getPassword().length()<6) throw new RuntimeException("Mật khẩu phải ít nhất 6 ký tự!");
        if (userRepository.existsByUsernameIgnoreCase(username)) throw new RuntimeException("Tên đăng nhập đã tồn tại!");

        User user=new User(); user.setUsername(username); user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRole(User.Role.USER); user.setIsLocked(false);
        Subject subject;

        if (request.getLinkSubjectId()!=null) {
            subject=subjectRepository.findById(request.getLinkSubjectId()).orElseThrow(() -> new RuntimeException("Không tìm thấy sinh viên!"));
            if (subject.getLinkedUser()!=null) throw new RuntimeException("Sinh viên này đã được liên kết với tài khoản khác!");
            subjectLinkService.consumeToken(request.getLinkVerificationToken(),request.getLinkSubjectId());
            user.setEmail(subject.getEmail()); user.setFullName(subject.getFullName());
        } else {
            if (request.getFullName()==null || request.getFullName().isBlank()) throw new RuntimeException("Họ tên sinh viên không được để trống!");
            validateFullName(request.getFullName());
            if (request.getStudentCode()==null || request.getStudentCode().isBlank()) throw new RuntimeException("Mã sinh viên không được để trống!");
            String studentCode=request.getStudentCode().trim();
            if (!studentCode.matches("^\\d{8}$")) throw new RuntimeException("Mã sinh viên phải gồm đúng 8 chữ số!");
            String email=request.getEmail()==null?null:request.getEmail().trim();
            if (email != null && !email.isBlank()) {
                if (!email.matches("^[A-Za-z0-9+_.-]+@(.+)$")) throw new RuntimeException("Email không hợp lệ!");
                if (userRepository.existsByEmailIgnoreCase(email)) throw new RuntimeException("Email này đã được sử dụng bởi tài khoản khác!");
                subjectLinkService.consumeEmailToken(request.getEmailVerificationToken(),email);
            } else email=null;
            if (request.getPhone()!=null && !request.getPhone().isBlank() && !request.getPhone().matches("^[0-9]+$"))
                throw new RuntimeException("Số điện thoại chỉ được chứa chữ số!");

            user.setEmail(email); user.setFullName(request.getFullName().trim());
            Integer maxLabel=subjectRepository.findMaxFaceLabelIncludingDeleted(); int nextLabel=maxLabel==null?1:maxLabel+1;
            subject=new Subject(); subject.setFullName(request.getFullName().trim()); subject.setStudentCode(studentCode);
            subject.setDateOfBirth(request.getDateOfBirth()); subject.setPhone(request.getPhone()); subject.setEmail(email);
            subject.setAddress(request.getAddress()); subject.setNotes(request.getNotes()); subject.setFaceLabel(nextLabel);
            subject.setFaceImagesPath("./faces_db/subject_"+nextLabel+"/"); subject.setIsTrained(false);
        }
        User saved=userRepository.save(user); subject.setLinkedUser(saved); subjectRepository.save(subject); return toDTO(saved);
    }

    @Transactional
    public UserResponse registerTeacher(RegisterTeacherRequest request) {
        if (teacherRegisterCode != null && !teacherRegisterCode.isBlank()) {
            String provided = request.getInviteCode() == null ? "" : request.getInviteCode().trim();
            if (!teacherRegisterCode.trim().equals(provided)) {
                throw new RuntimeException("Mã đăng ký giảng viên không hợp lệ!");
            }
        }
        String username = usernamePolicy.normalizeAndValidate(request.getUsername());
        if (request.getPassword() == null || request.getPassword().length() < 6) {
            throw new RuntimeException("Mật khẩu phải ít nhất 6 ký tự!");
        }
        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw new RuntimeException("Tên đăng nhập đã tồn tại!");
        }
        if (request.getFullName() == null || request.getFullName().isBlank()) {
            throw new RuntimeException("Họ tên giảng viên không được để trống!");
        }
        validateFullName(request.getFullName());

        String email = request.getEmail() == null ? null : request.getEmail().trim();
        if (email != null && !email.isBlank()) {
            if (!email.matches("^[A-Za-z0-9+_.-]+@(.+)$")) {
                throw new RuntimeException("Email không hợp lệ!");
            }
            if (userRepository.existsByEmailIgnoreCase(email)) {
                throw new RuntimeException("Email này đã được sử dụng bởi tài khoản khác!");
            }
        } else {
            email = null;
        }

        User teacher = new User();
        teacher.setUsername(username);
        teacher.setPassword(passwordEncoder.encode(request.getPassword()));
        teacher.setFullName(request.getFullName().trim());
        teacher.setEmail(email);
        teacher.setRole(User.Role.ADMIN);
        teacher.setIsLocked(false);
        teacher.setIsDeleted(false);
        teacher.setSessionVersion(0L);
        return toDTO(userRepository.save(teacher));
    }

    @Transactional
    public void adminResetPassword(Long id, AdminResetPasswordRequest request) {
        User user=findById(id);
        if (request.getNewPassword()==null || request.getNewPassword().length()<6) throw new RuntimeException("Mật khẩu mới phải ít nhất 6 ký tự!");
        if (!request.getNewPassword().equals(request.getConfirmPassword())) throw new RuntimeException("Xác nhận mật khẩu không khớp!");
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        user.setSessionVersion((user.getSessionVersion()==null?0L:user.getSessionVersion())+1L);
        userRepository.save(user);
    }

    public PagedResponse<UserResponse> getAll(String search,int page,int size) {
        Specification<User> spec=UserSpecification.filter(search);
        return PagedResponse.of(userRepository.findAll(spec,PageRequest.of(page,size,Sort.by("id").ascending())),this::toDTO);
    }
    public void lockUser(Long id){User u=findById(id);if(isAdmin(u))throw new RuntimeException("Không thể khóa tài khoản ADMIN!");u.setIsLocked(true);userRepository.save(u);}
    public void unlockUser(Long id){User u=findById(id);u.setIsLocked(false);userRepository.save(u);}
    public void delete(Long id) {
        User user = findById(id);
        if (isAdmin(user)) throw new RuntimeException("Không thể xóa tài khoản ADMIN!");
        Subject subject = subjectRepository.findByLinkedUserId(user.getId()).orElse(null);
        if (subject != null) {
            faceDataService.deleteSubject(subject.getId());
            return;
        }
        user.setIsDeleted(true);
        user.setIsLocked(true);
        userRepository.save(user);
    }

    public UserResponse toDTO(User e){return UserResponse.builder().id(e.getId()).username(e.getUsername()).fullName(e.getFullName()).email(e.getEmail()).role(e.getRole()!=null?e.getRole().name():null).isLocked(e.getIsLocked()).createdAt(e.getCreatedAt()).build();}
    private void validateFullName(String name){String n=name==null?"":name.trim();if(!n.matches("^[\\p{L}]+(?: +[\\p{L}]+)*$"))throw new RuntimeException("Họ và tên chỉ được chứa chữ và khoảng trắng.");}
    public User findById(Long id){return userRepository.findById(id).orElseThrow(() -> new RuntimeException("Không tìm thấy user id: "+id));}
    private boolean isAdmin(User u){return u.getRole()!=null && u.getRole()==User.Role.ADMIN;}
}
