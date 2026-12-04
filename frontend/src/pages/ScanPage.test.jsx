import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ScanPage from './ScanPage';
import api from '../api/axios';

const mockToast = {
    success: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    info: jest.fn(),
};

jest.mock('../api/axios', () => ({
    __esModule: true,
    default: {
        get: jest.fn(),
        post: jest.fn(),
        delete: jest.fn(),
    },
}));

jest.mock('../components/Toast', () => ({
    useToast: () => mockToast,
}));

let mockAttendanceHandler;
let mockScanHandler;

jest.mock('../hooks/useWebSocket', () => ({
    useWebSocket: (attendanceHandler, scanHandler) => {
        mockAttendanceHandler = attendanceHandler;
        mockScanHandler = scanHandler;
        return {
            sendFrame: jest.fn(),
            sendScanFrame: jest.fn(),
            isConnected: () => false,
        };
    },
}));

jest.mock('react-webcam', () => {
    const React = require('react');
    return React.forwardRef((props, ref) => {
        React.useImperativeHandle(ref, () => ({
            getScreenshot: () => 'data:image/jpeg;base64,test',
            video: null,
        }));
        return <div data-testid="webcam" />;
    });
});

beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem('role', 'USER');
    localStorage.setItem('username', 'student');
    window.confirm = jest.fn(() => true);
    HTMLCanvasElement.prototype.getContext = jest.fn(() => ({ clearRect: jest.fn() }));

    api.get.mockImplementation((url) => {
        if (url === '/subjects/me') {
            return Promise.resolve({ data: { id: 7, fullName: 'Nguyễn Văn A', studentCode: '22662399' } });
        }
        if (url === '/sessions/stats/me') {
            return Promise.resolve({ data: { attendedSessions: 0, totalSessions: 0, attendanceRate: 0, recentRecords: [] } });
        }
        return Promise.resolve({ data: [] });
    });
    api.delete.mockResolvedValue({ data: {} });
    api.post.mockResolvedValue({ data: { imageCount: 1 } });
});

test('deleting face data does not automatically start a new capture', async () => {
    render(<ScanPage />);

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/subjects/me'));
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký/i }));

    const deleteButton = await screen.findByTitle('Xoá dữ liệu khuôn mặt');
    fireEvent.click(deleteButton);

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/face/reset/7'));
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(api.post).not.toHaveBeenCalledWith('/face/collect/7', expect.anything());
});

test('stopping face collection ignores an in-flight response and does not continue the loop', async () => {
    let resolveCollect;
    api.post.mockImplementation((url) => {
        if (url === '/face/collect/7') {
            return new Promise(resolve => { resolveCollect = resolve; });
        }
        return Promise.resolve({ data: {} });
    });

    const { container } = render(<ScanPage />);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/subjects/me'));
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký/i }));

    fireEvent.click(await screen.findByTitle('Bắt đầu thu thập'));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/face/collect/7', expect.anything()));

    const progress = container.querySelector('.progress-percent-small');
    expect(progress).toHaveTextContent('0%');

    fireEvent.click(await screen.findByTitle('Dừng'));
    await act(async () => {
        resolveCollect({ data: { imageCount: 16 } });
        await Promise.resolve();
    });
    await new Promise(resolve => setTimeout(resolve, 350));

    expect(progress).toHaveTextContent('0%');
    expect(api.post.mock.calls.filter(([url]) => url === '/face/collect/7')).toHaveLength(1);
    expect(api.post.mock.calls.some(([url]) => url === '/face/train/7')).toBe(false);
});

test('switching away from registration cancels the active collection run', async () => {
    let resolveCollect;
    api.post.mockImplementation((url) => {
        if (url === '/face/collect/7') {
            return new Promise(resolve => { resolveCollect = resolve; });
        }
        return Promise.resolve({ data: {} });
    });

    render(<ScanPage />);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/subjects/me'));
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký/i }));
    fireEvent.click(await screen.findByTitle('Bắt đầu thu thập'));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/face/collect/7', expect.anything()));

    fireEvent.click(screen.getByRole('button', { name: /Điểm danh/i }));
    await act(async () => {
        resolveCollect({ data: { imageCount: 20 } });
        await Promise.resolve();
    });
    await new Promise(resolve => setTimeout(resolve, 350));

    expect(api.post.mock.calls.filter(([url]) => url === '/face/collect/7')).toHaveLength(1);
    expect(api.post.mock.calls.some(([url]) => url === '/face/train/7')).toBe(false);
});

test('successful face scan no longer renders confidence', async () => {
    render(<ScanPage />);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/subjects/me'));

    act(() => {
        mockScanHandler({
            recognized: true,
            username: 'student',
            fullName: 'Nguyễn Văn A',
            studentCode: '22662399',
            className: 'DHKHMT18ATT',
            confidence: 91.7,
            faceX: 10,
            faceY: 10,
            faceW: 100,
            faceH: 100,
        });
    });

    expect((await screen.findAllByText('Nguyễn Văn A')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Độ chính xác/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/91\.7%/)).not.toBeInTheDocument();
});


test('registration screen updates capture progress cleanly without extra quality clutter', async () => {
    let resolveCollect;
    api.post.mockImplementation(url => url === '/face/collect/7'
        ? new Promise(resolve => { resolveCollect = resolve; })
        : Promise.resolve({ data: {} }));
    const { container } = render(<ScanPage />);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/subjects/me'));
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký/i }));
    fireEvent.click(await screen.findByTitle('Bắt đầu thu thập'));
    await waitFor(() => expect(resolveCollect).toBeDefined());
    await act(async () => {
        resolveCollect({ data: { imageCount: 5 } });
    });
    expect(container.querySelector('.progress-percent-small')).toHaveTextContent('10%');
    expect(screen.queryByTestId('face-quality-panel')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByTitle('Dừng'));
});
test('multi-frame recognition progress is informational, not attendance success', async () => {
    render(<ScanPage />);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/subjects/me'));
    act(() => {
        mockAttendanceHandler({ recognized: false, verificationProgress: 1,
            verificationRequired: 3, message: 'Đang xác nhận khuôn mặt: 1/3 khung hình.' });
    });
    expect(await screen.findByText('Đang xác nhận khuôn mặt: 1/3 khung hình.')).toBeInTheDocument();
    expect(mockToast.success).not.toHaveBeenCalled();
    act(() => {
        mockAttendanceHandler({ recognized: false, verificationProgress: 2,
            verificationRequired: 3, message: 'Đang xác nhận khuôn mặt: 2/3 khung hình.' });
    });
    expect(await screen.findByText('Đang xác nhận khuôn mặt: 2/3 khung hình.')).toBeInTheDocument();
    expect(mockToast.success).not.toHaveBeenCalled();
});