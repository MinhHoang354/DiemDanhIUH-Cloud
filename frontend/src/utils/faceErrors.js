const FACE_ERROR_MESSAGES = {
    FACE_DUPLICATE: 'Khuôn mặt này đã được đăng ký cho tài khoản khác. Vui lòng liên hệ quản trị viên.',
    FACE_RETRY_REQUIRED: 'Chưa thể xác nhận khuôn mặt. Vui lòng nhìn thẳng vào camera và thử lại.',
    FACE_NOT_FOUND: 'Không tìm thấy khuôn mặt. Vui lòng nhìn thẳng vào camera.',
    FACE_MULTIPLE_FACES: 'Chỉ để một khuôn mặt trong khung hình.',
    FACE_TOO_SMALL: 'Khuôn mặt quá nhỏ hoặc không đầy đủ. Vui lòng lại gần camera.',
    FACE_SERVICE_UNAVAILABLE: 'Dịch vụ nhận diện khuôn mặt tạm thời không khả dụng. Vui lòng thử lại.',
};

export const getFaceErrorMessage = (code, fallback = 'Không thể xử lý khuôn mặt. Vui lòng thử lại.') =>
    FACE_ERROR_MESSAGES[code] || fallback;

export const shouldStopFaceCapture = (code) =>
    code === 'FACE_DUPLICATE' || code === 'FACE_RETRY_REQUIRED' || code === 'FACE_SERVICE_UNAVAILABLE';

