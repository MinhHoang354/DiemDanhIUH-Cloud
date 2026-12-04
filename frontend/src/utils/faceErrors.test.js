import { getFaceErrorMessage, shouldStopFaceCapture } from './faceErrors';


test('duplicate face uses the generic privacy-safe message', () => {
    expect(getFaceErrorMessage('FACE_DUPLICATE')).toBe(
        'Khuôn mặt này đã được đăng ký cho tài khoản khác. Vui lòng liên hệ quản trị viên.'
    );
});

test('uncertain face asks the user to retry with a frontal face', () => {
    expect(getFaceErrorMessage('FACE_RETRY_REQUIRED')).toBe(
        'Chưa thể xác nhận khuôn mặt. Vui lòng nhìn thẳng vào camera và thử lại.'
    );
});

test('duplicate and retry errors stop automatic capture', () => {
    expect(shouldStopFaceCapture('FACE_DUPLICATE')).toBe(true);
    expect(shouldStopFaceCapture('FACE_RETRY_REQUIRED')).toBe(true);
    expect(shouldStopFaceCapture('FACE_SERVICE_UNAVAILABLE')).toBe(true);
});

test('missing face is a recoverable capture message, not service busy', () => {
    expect(getFaceErrorMessage('FACE_NOT_FOUND')).toBe(
        'Không tìm thấy khuôn mặt. Vui lòng nhìn thẳng vào camera.'
    );
    expect(shouldStopFaceCapture('FACE_NOT_FOUND')).toBe(false);
});

test('small face asks to move closer without stopping auto collection', () => {
    expect(getFaceErrorMessage('FACE_TOO_SMALL')).toBe(
        'Khuôn mặt quá nhỏ hoặc không đầy đủ. Vui lòng lại gần camera.'
    );
    expect(shouldStopFaceCapture('FACE_TOO_SMALL')).toBe(false);
});

test('service unavailable is reported as a service problem, not a missing face', () => {
    expect(getFaceErrorMessage('FACE_SERVICE_UNAVAILABLE')).toBe(
        'Dịch vụ nhận diện khuôn mặt tạm thời không khả dụng. Vui lòng thử lại.'
    );
});
