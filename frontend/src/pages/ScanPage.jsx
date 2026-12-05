import { useRef, useState, useCallback, useEffect } from 'react';
import Webcam from 'react-webcam';
import api from '../api/axios';
import { useWebSocket } from '../hooks/useWebSocket';
import { useToast } from '../components/Toast';
import { IconSwitchCam } from '../components/ActionIcons';
import { getFaceErrorMessage, shouldStopFaceCapture } from '../utils/faceErrors';
import { getAuthRole, getAuthUsername } from '../utils/authSession';
import './ScanPage.css';

function IconScan(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/></svg>; }
function IconReg(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>; }
function IconPlay(props) { return <svg viewBox="0 0 24 24" fill="currentColor" {...props}><polygon points="5 3 19 12 5 21 5 3"/></svg>; }
function IconStop(props) { return <svg viewBox="0 0 24 24" fill="currentColor" {...props}><rect x="3" y="3" width="18" height="18" rx="2"/></svg>; }
function IconCam(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>; }
function IconCheck(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" {...props}><polyline points="20 6 9 17 4 12"/></svg>; }
function IconInfo(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>; }
function IconX(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>; }
function IconUser(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>; }
function IconBook(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>; }
function IconClock(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>; }
function IconFocus(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><circle cx="12" cy="12" r="3"/><path d="M7 3H5a2 2 0 0 0-2 2v2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/></svg>; }
function IconTrendUp(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><path d="M23 6l-9.5 9.5-5-5L2 17"/><polyline points="17 6 23 6 23 12"/></svg>; }
function IconCalendar(props) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>; }

export default function ScanPage() {
    const toast = useToast();
    const role = getAuthRole();
    const webcamRef = useRef(null);
    const canvasRef = useRef(null);
    const streamRef = useRef(null);
    const streamSuccessRef = useRef(false);
    const streamWaitingResponseRef = useRef(false);
    const lastStreamSendAtRef = useRef(0);
    const noFaceTimeoutRef = useRef(null);
    const errorToastShownRef = useRef(false);
    const waitingResponseRef = useRef(false);
    const lastScanSendAtRef = useRef(0);
    const statusTextRef = useRef('');
    const scanAnimRef = useRef(null);
    const lastFoundRef = useRef(false);
    const scanIntervalRef = useRef(null);
    const captureRunIdRef = useRef(0);
    const captureActiveRef = useRef(false);
    const trainingActiveRef = useRef(false);
    const [hasWarnedWebcam, setHasWarnedWebcam] = useState(false);
    const [isResettingFace, setIsResettingFace] = useState(false);
    const [mySubject, setMySubject] = useState(null);
    const [openSessions, setOpenSessions] = useState([]);
    const [activeSession, setActiveSession] = useState(null);
    const streamErrorShownRef = useRef(false);
    const [selectedSessionId, setSelectedSessionId] = useState('');
    const [mode, setMode] = useState('recognize');
    const [facingMode, setFacingMode] = useState('user');
    const [isFocused, setIsFocused] = useState(false);
    const [status, setStatus] = useState('');
    useEffect(() => { statusTextRef.current = status; }, [status]);
    useEffect(() => { api.get('/face/warmup').catch(() => {}); }, []);
    const [statusType, setStatusType] = useState('info');
    const [result, setResult] = useState(null);
    const [imageCount, setImageCount] = useState(0);
    const [isCapturing, setIsCapturing] = useState(false);
    const [isTraining, setIsTraining] = useState(false);
    const [isStreaming, setIsStreaming] = useState(false);
    const [wsConnected, setWsConnected] = useState(false);

    const [subjects, setSubjects] = useState([]);
    const [selectedSubjectId, setSelectedSubjectId] = useState('');

    const [attendanceStats, setAttendanceStats] = useState({ present: 0, total: 0, percent: 0 });
    const [recentAttendance, setRecentAttendance] = useState([]);

    const { sendFrame, sendScanFrame, isConnected } = useWebSocket(handleWsMessage, handleScanMessage);

    const HISTORY_STATUS_MAP = {
    PRESENT: { label: 'Có mặt',   cls: 'present' },
    ABSENT:  { label: 'Vắng mặt', cls: 'absent'  },
    LATE:    { label: 'Đi muộn',  cls: 'late'    },
    EXCUSED: { label: 'Có phép',  cls: 'excused' },
};

    const handleResetFace = async () => {
        if (!activeSubjectId) return;
        if (!window.confirm('Xoá toàn bộ dữ liệu khuôn mặt đã đăng ký?')) return;

        setIsResettingFace(true);
        try {
            await api.delete(`/face/reset/${activeSubjectId}`);
            setImageCount(0);
            setStatus('');
            setMySubject(prev => prev ? { ...prev, isTrained: false } : prev);
            toast.success('Đã xoá dữ liệu khuôn mặt.');
        } catch (err) {
            toast.error(err.response?.data?.message || 'Xoá dữ liệu thất bại!');
        } finally {
            setIsResettingFace(false);
        }
    };

    useEffect(() => {
        if (role !== 'ADMIN') loadMyInfo();
    }, [role]);

    useEffect(() => {
        if (role === 'ADMIN') setMode('recognize');
    }, [role]);

    useEffect(() => {
        if (role !== 'ADMIN' && mySubject) {
            checkActiveSession();
            const interval = setInterval(checkActiveSession, 30000);
            return () => clearInterval(interval);
        }
    }, [mySubject, role]);

    useEffect(() => {
        if (!activeSession?.endTime) return;
        const check = () => {
            if (new Date(activeSession.endTime) <= new Date()) {
                setActiveSession(null);
                setSelectedSessionId('');
            }
        };
        check();
        const timer = setInterval(check, 5000);
        return () => clearInterval(timer);
    }, [activeSession?.endTime]);

    useEffect(() => {
        const iv = setInterval(() => setWsConnected(isConnected()), 1000);
        return () => clearInterval(iv);
    }, [isConnected]);

    useEffect(() => () => {
        captureRunIdRef.current += 1;
        captureActiveRef.current = false;
        trainingActiveRef.current = false;
        streamWaitingResponseRef.current = false;
        if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
        if (streamRef.current) clearInterval(streamRef.current);
        if (scanAnimRef.current) cancelAnimationFrame(scanAnimRef.current);
        if (noFaceTimeoutRef.current) clearTimeout(noFaceTimeoutRef.current);
    }, []);

    useEffect(() => {
        if (mode === 'register' && role === 'ADMIN') {
            api.get('/subjects', { params: { page: 0, size: 999 } })
                .then(r => setSubjects(r.data.content ?? []))
                .catch(() => setSubjects([]));
        }
    }, [mode, role]);

    useEffect(() => {
    if (mySubject && role !== 'ADMIN') {
        loadAttendanceStats();
    }
}, [mySubject, role]);

async function loadAttendanceStats() {
    try {
        const res = await api.get('/sessions/stats/me');
        const data = res.data;

        setAttendanceStats({
            present: data.attendedSessions,
            total: data.totalSessions,
            percent: Math.round(data.attendanceRate),
        });

        setRecentAttendance(
            (data.recentRecords ?? []).map(r => ({
                id: r.sessionId,
                sessionName: r.sessionName,
                date: r.date,
                status: r.status,
            }))
        );
    } catch (err) {
        console.error('Lỗi lấy điểm chuyên cần:', err);
        setAttendanceStats({ present: 0, total: 0, percent: 0 });
        setRecentAttendance([]);
    }
}

    async function loadMyInfo() {
        try {
            const subjectRes = await api.get('/subjects/me');
            const sub = subjectRes.data;
            setMySubject(sub);
            if (sub?.id && !sub.isTrained) {
                try {
                    const q = await api.get(`/face/quality/${sub.id}`);
                    const cnt = Number(q.data?.imageCount) || 0;
                    if (cnt > 0) setImageCount(Math.min(cnt, 50));
                } catch {}
            }
        } catch (err) {
            console.error('Lỗi:', err);
        }
    }

    async function checkActiveSession() {
        try {
            const res = await api.get('/sessions/active/me');
            const matched = res.data ?? [];
            setOpenSessions(matched);
            setActiveSession(prev => {
                if (prev && matched.some(s => s.id === prev.id)) return prev;
                if (matched.length === 1) return matched[0];
                return null;
            });
        } catch {
            setOpenSessions([]);
            setActiveSession(null);
        }
    }

    useEffect(() => {
        setSelectedSessionId(activeSession ? String(activeSession.id) : '');
    }, [activeSession]);

    function handleWsMessage(data) {
        streamWaitingResponseRef.current = false;
        if (captureActiveRef.current || trainingActiveRef.current) return;
        setResult(data);
        if (data.recognized) {
            if (streamSuccessRef.current) return;
            streamSuccessRef.current = true;
            setStatus(`Điểm danh thành công: ${data.fullName}`);
            setStatusType('success');
            drawFaceBox(data.faceX, data.faceY, data.faceW, data.faceH, data.fullName);
            toast.success({ title: 'Điểm danh thành công!', message: data.fullName });
            stopStream();
        } else {
            setStatus(data.message || 'Không nhận diện được');
            setStatusType(data.verificationProgress > 0 ? 'info' : 'error');
            clearCanvas();

            const isIdentityMismatch = data.message?.includes('không khớp với tài khoản');
            const isServerError = data.message?.startsWith('Lỗi');

            if (isIdentityMismatch && !streamErrorShownRef.current) {
                streamErrorShownRef.current = true;
                toast.error('Khuôn mặt không hợp lệ! Vui lòng dùng đúng khuôn mặt của bạn.');
                stopStream();
            } else if (isServerError && !streamErrorShownRef.current) {
                streamErrorShownRef.current = true;
                toast.error(data.message);
                stopStream();
            }
        }
    }

    function handleScanMessage(data) {
        waitingResponseRef.current = false;
        if (captureActiveRef.current || trainingActiveRef.current) return;

        if (data.recognized) {
            const loggedInUsername = getAuthUsername();

            if (role !== 'ADMIN' && data.username && data.username.toLowerCase() !== (loggedInUsername || '').toLowerCase()) {
                lastFoundRef.current = false;
                setResult(null);
                setStatus('Khuôn mặt không khớp với tài khoản đang đăng nhập!');
                setStatusType('error');
                clearCanvas();

                if (!errorToastShownRef.current) {
                    errorToastShownRef.current = true;
                    toast.error('Khuôn mặt không khớp với tài khoản đang đăng nhập! Vui lòng dùng đúng khuôn mặt của bạn.');
                }
                stopScan();
                return;
            }

            lastFoundRef.current = true;

            if (noFaceTimeoutRef.current) { clearTimeout(noFaceTimeoutRef.current); noFaceTimeoutRef.current = null; }

            setResult(data);
            setStatus('Đã phát hiện khuôn mặt');
            setStatusType('success');
            drawFaceBox(data.faceX, data.faceY, data.faceW, data.faceH, data.fullName);
            toast.success('Đã phát hiện khuôn mặt');

            if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
            if (scanAnimRef.current) { cancelAnimationFrame(scanAnimRef.current); scanAnimRef.current = null; }
            setIsFocused(false);
            clearCanvas();
        } else {
            lastFoundRef.current = false;
            console.log('Scan chưa khớp:', data.message);

            const isServerError = data.message?.startsWith('Lỗi')
                || data.message?.includes('Dịch vụ nhận diện khuôn mặt')
                || data.message?.startsWith('Không thể xử lý khuôn mặt');
            const isIdentityMismatch = data.message?.includes('không khớp với tài khoản');

            setStatus(data.message || 'Đang tìm khuôn mặt trong khung hình...');
            setStatusType(isServerError || isIdentityMismatch ? 'error' : 'info');

            if (isIdentityMismatch && !errorToastShownRef.current) {
                errorToastShownRef.current = true;
                toast.error('Khuôn mặt không hợp lệ! Vui lòng dùng đúng khuôn mặt của bạn.');
                stopScan();
            } else if (isServerError && !errorToastShownRef.current) {
                errorToastShownRef.current = true;
                toast.error(data.message || 'Lỗi hệ thống nhận diện!');
                stopScan();
            }
        }
    }

    const drawFaceBox = useCallback((fX, fY, fW, fH, label) => {
        const canvas = canvasRef.current, video = webcamRef.current?.video;
        if (!canvas || !video) return;
        const sx = video.clientWidth / video.videoWidth;
        const sy = video.clientHeight / video.videoHeight;
        canvas.width = video.clientWidth;
        canvas.height = video.clientHeight;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const x = canvas.width - ((fX + fW) * sx), y = fY * sy, w = fW * sx, h = fH * sy;
        const drawX = facingMode === 'environment' ? fX * sx : x;
        ctx.strokeStyle = '#1976d2';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(drawX, y, w, h);
        ctx.fillStyle = 'rgba(25,118,210,0.85)';
        ctx.beginPath();
        ctx.roundRect(drawX, y - 30, w, 30, [6, 6, 0, 0]);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(label, drawX + 8, y - 10);
    }, [facingMode]);

    const clearCanvas = useCallback(() => {
        const c = canvasRef.current;
        if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height);
    }, []);

    const formatDateTime = (iso) => {
        if (!iso) return '--';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '--';
        const pad = (n) => String(n).padStart(2, '0');
        return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    };

    const drawScanningBox = useCallback(() => {
        const canvas = canvasRef.current;
        const video = webcamRef.current?.video;
        if (!canvas || !video) return;

        canvas.width = video.clientWidth;
        canvas.height = video.clientHeight;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const size = Math.min(canvas.width, canvas.height) * 0.58;
        const x = (canvas.width - size) / 2;
        const y = (canvas.height - size) / 2;
        const cL = size * 0.13;

        ctx.strokeStyle = '#1976d2';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        [
            [[x, y + cL], [x, y], [x + cL, y]],
            [[x + size - cL, y], [x + size, y], [x + size, y + cL]],
            [[x + size, y + size - cL], [x + size, y + size], [x + size - cL, y + size]],
            [[x + cL, y + size], [x, y + size], [x, y + size - cL]],
        ].forEach(([s, m, e]) => {
            ctx.beginPath(); ctx.moveTo(...s); ctx.lineTo(...m); ctx.lineTo(...e); ctx.stroke();
        });

        const scanY = y + ((Date.now() % 1800) / 1800) * size;
        const grad = ctx.createLinearGradient(x, scanY - 24, x, scanY + 24);
        grad.addColorStop(0, 'rgba(25, 118, 210, 0)');
        grad.addColorStop(0.5, 'rgba(25, 118, 210, 0.55)');
        grad.addColorStop(1, 'rgba(25, 118, 210, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, scanY - 24, size, 48);

        const rawLabel = statusTextRef.current || 'Vui lòng đưa khuôn mặt vào giữa...';
        const labelText = rawLabel.length > 42 ? `${rawLabel.slice(0, 40)}...` : rawLabel;
        const fontSize = canvas.width < 340 ? 11 : 13;
        ctx.font = `600 ${fontSize}px "Be Vietnam Pro", Roboto, sans-serif`;
        const textWidth = ctx.measureText(labelText).width;
        const padX = 14, padY = 8;
        const boxW = Math.min(canvas.width - 20, textWidth + padX * 2);
        const boxH = fontSize + padY * 2;
        const boxX = canvas.width / 2 - boxW / 2;
        const boxY = Math.min(canvas.height - boxH - 10, y + size + 12);

        ctx.fillStyle = 'rgba(13, 27, 42, 0.75)';
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, 20);
        ctx.fill();

        ctx.fillStyle = '#64b5f6';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, canvas.width / 2, boxY + boxH / 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
    }, []);

    const stopScan = useCallback(() => {
        setIsFocused(false);
        lastFoundRef.current = false;
        waitingResponseRef.current = false;
        if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
        if (scanAnimRef.current) { cancelAnimationFrame(scanAnimRef.current); scanAnimRef.current = null; }
        if (noFaceTimeoutRef.current) { clearTimeout(noFaceTimeoutRef.current); noFaceTimeoutRef.current = null; }
        setStatus('');
        setResult(null);
        clearCanvas();
    }, [clearCanvas]);

    const startScan = useCallback(() => {
        if (role !== 'ADMIN' && !mySubject?.isTrained) {
            toast.warning('Bạn chưa có dữ liệu khuôn mặt. Vui lòng chọn Đăng ký và thu thập dữ liệu khuôn mặt trước.');
            return;
        }
        if (captureActiveRef.current || trainingActiveRef.current || isCapturing || isTraining || isStreaming) {
            toast.warning(isStreaming
                ? 'Đang điểm danh. Hãy dừng điểm danh trước khi quét khuôn mặt.'
                : 'Đang thu thập hoặc train dữ liệu khuôn mặt. Vui lòng chờ hoàn tất.');
            return;
        }
        if (!isConnected()) { toast.error('WebSocket chưa kết nối!'); return; }
        setIsFocused(true);
        setResult(null);
        setStatus('Vui lòng đưa khuôn mặt vào giữa...');
        setStatusType('info');
        lastFoundRef.current = false;
        waitingResponseRef.current = false;
        errorToastShownRef.current = false;

        const animate = () => {
            if (!lastFoundRef.current) drawScanningBox();
            scanAnimRef.current = requestAnimationFrame(animate);
        };
        scanAnimRef.current = requestAnimationFrame(animate);

        const dispatchScanFrame = () => {
            if (!isConnected() || lastFoundRef.current) return;
            if (waitingResponseRef.current && Date.now() - lastScanSendAtRef.current < 8000) return;
            const img = webcamRef.current?.getScreenshot();
            if (img) {
                waitingResponseRef.current = true;
                lastScanSendAtRef.current = Date.now();
                sendScanFrame(img);
            }
        };

        dispatchScanFrame();
        if (scanIntervalRef.current) clearInterval(scanIntervalRef.current);
        scanIntervalRef.current = setInterval(() => {
            dispatchScanFrame();
        }, 800);

    }, [role, mySubject?.isTrained, isConnected, sendScanFrame, drawScanningBox, toast, stopScan, isCapturing, isTraining, isStreaming]);

    const startStream = useCallback(() => {
        if (captureActiveRef.current || trainingActiveRef.current) {
            toast.warning('Đang thu thập hoặc train dữ liệu khuôn mặt. Vui lòng chờ hoàn tất.');
            return;
        }
        if (streamWaitingResponseRef.current) {
            toast.warning('Đang chờ xử lý khung hình trước đó. Vui lòng thử lại sau một chút.');
            return;
        }
        if (!isConnected()) { toast.error('WebSocket chưa kết nối!'); return; }
        if (!activeSession) { toast.warning('Chưa có buổi điểm danh nào được mở!'); return; }

        stopScan();
        streamSuccessRef.current = false;
        streamErrorShownRef.current = false;
        setIsStreaming(true);
        const dispatchStreamFrame = () => {
            if (!isConnected() || streamSuccessRef.current) return;
            if (streamWaitingResponseRef.current && Date.now() - lastStreamSendAtRef.current < 8000) return;
            const img = webcamRef.current?.getScreenshot();
            if (img) {
                streamWaitingResponseRef.current = true;
                lastStreamSendAtRef.current = Date.now();
                sendFrame(img, activeSession.id);
            }
        };

        dispatchStreamFrame();
        streamRef.current = setInterval(dispatchStreamFrame, 500);
    }, [sendFrame, activeSession, isConnected, toast, stopScan]);

    const stopStream = useCallback(() => {
        clearInterval(streamRef.current);
        setIsStreaming(false);
        setStatus('');
        clearCanvas();
    }, [clearCanvas]);

    const activeSubjectId = role === 'ADMIN' ? selectedSubjectId : mySubject?.id;

    const captureRegister = useCallback(async (runId) => {
        if (captureRunIdRef.current !== runId || !captureActiveRef.current) return false;

        const batch = [];
        for (let i = 0; i < 5; i += 1) {
            if (captureRunIdRef.current !== runId || !captureActiveRef.current) return false;
            const shot = webcamRef.current?.getScreenshot();
            if (shot) batch.push(shot);
            if (i < 4) {
                await new Promise(resolve => setTimeout(resolve, 130));
            }
        }

        if (batch.length === 0) {
            if (captureRunIdRef.current !== runId || !captureActiveRef.current) return false;
            if (!hasWarnedWebcam) {
                setHasWarnedWebcam(true);
                toast.warning('Webcam chưa sẵn sàng! Vui lòng đợi...');
                setTimeout(() => setHasWarnedWebcam(false), 3000);
            }
            return true;
        }
        setHasWarnedWebcam(false);

        try {
            let res;
            try {
                res = await api.post(`/face/collect-batch/${activeSubjectId}`, { images: batch });
            } catch (batchErr) {
                const st = batchErr.response?.status;
                const code = batchErr.response?.data?.code;
                if (st === 404 || st === 405 || (st === 403 && !code)) {
                    res = await api.post(`/face/collect/${activeSubjectId}`, { image: batch[batch.length - 1] });
                } else {
                    throw batchErr;
                }
            }

            // Người dùng có thể đã bấm DỪNG/chuyển tab trong lúc request đang chạy.
            // Response cũ tuyệt đối không được cập nhật % hoặc kích hoạt train.
            if (captureRunIdRef.current !== runId || !captureActiveRef.current) return false;

            const count = Number(res.data.imageCount) || 0;
            setImageCount(Math.min(count, 50));
            setStatus(count < 50 ? `Đang thu thập khuôn mặt (${count}/50 ảnh)...` : '');
            setStatusType('info');

            if (count >= 50) {
                trainingActiveRef.current = true;
                setIsTraining(true);
                setStatus('Đã thu thập dữ liệu khuôn mặt, đang hoàn tất hồ sơ');
                setStatusType('info');

                try {
                    const trainRes = await api.post(`/face/train/${activeSubjectId}`);
                    if (captureRunIdRef.current !== runId) return false;
                    setStatus(trainRes.data.message || 'Train thành công!');
                    setStatusType('success');
                    setMySubject(prev => prev ? { ...prev, isTrained: true } : prev);
                    toast.success(trainRes.data.message || 'Đã train xong!');
                } catch (err) {
                    if (captureRunIdRef.current !== runId) return false;
                    const code = err.response?.data?.code;
                    const message = getFaceErrorMessage(
                        code,
                        err.response?.data?.message || 'Train thất bại, thử lại sau.'
                    );
                    setStatus(message);
                    setStatusType('error');
                    toast.error(message);
                } finally {
                    trainingActiveRef.current = false;
                    setIsTraining(false);
                    if (captureRunIdRef.current === runId) {
                        captureActiveRef.current = false;
                        setIsCapturing(false);
                    }
                }
                return false;
            }
            return true;
        } catch (err) {
            if (captureRunIdRef.current !== runId || !captureActiveRef.current) return false;

            const code = err.response?.data?.code;
            const message = getFaceErrorMessage(code, err.response?.data?.message);
            setStatus(message);
            setStatusType('error');
            if (shouldStopFaceCapture(code)) {
                captureRunIdRef.current += 1;
                captureActiveRef.current = false;
                setIsCapturing(false);
                toast.error(message);
                return false;
            }
            return true;
        }
    }, [activeSubjectId, toast, hasWarnedWebcam]);

    const startAutoCapture = () => {
        if (!activeSubjectId) return toast.warning('Chưa chọn sinh viên!');
        if (captureActiveRef.current || trainingActiveRef.current) {
            toast.warning('Đang thu thập hoặc train dữ liệu khuôn mặt. Vui lòng chờ hoàn tất.');
            return;
        }

        // Thu thập train và nhận diện dùng chung DeepFace ở Python. Không chạy song song.
        stopScan();
        stopStream();

        const runId = captureRunIdRef.current + 1;
        captureRunIdRef.current = runId;
        captureActiveRef.current = true;
        setIsCapturing(true);
        setResult(null);
        setStatus('Giữ khuôn mặt trong khung và xoay nhẹ góc mặt để thu thập 50 ảnh...');
        setStatusType('info');
        clearCanvas();

        const loop = async () => {
            while (captureRunIdRef.current === runId && captureActiveRef.current) {
                const shouldContinue = await captureRegister(runId);
                if (!shouldContinue || captureRunIdRef.current !== runId || !captureActiveRef.current) break;
                await new Promise(resolve => setTimeout(resolve, 120));
            }

            if (captureRunIdRef.current === runId) {
                captureActiveRef.current = false;
                setIsCapturing(false);
            }
        };

        void loop();
    };

    const stopCapture = () => {
        captureRunIdRef.current += 1;
        captureActiveRef.current = false;
        setIsCapturing(false);
    };

    const handleTrain = async () => {
        try {
            const res = await api.post('/face/train');
            toast.success(res.data.message || 'Train thành công!');
        } catch {
            toast.error('Train thất bại');
        }
    };

    const switchMode = m => {
        stopCapture();
        stopScan();
        stopStream();
        setMode(m);
        setResult(null);
        setStatus('');
        setImageCount(0);
        clearCanvas();
    };

    const initials = mySubject?.fullName?.split(' ').slice(-2).map(w => w[0]).join('') || '';
    const toggleCamera = () => {
        setFacingMode(prev => (prev === 'user' ? 'environment' : 'user'));
        clearCanvas();
    };

    return (
        <div className="scan-container">
            <div className="scan-body">
                <div className="scan-main">
                    {role !== 'ADMIN' && (
                        <div className="scan-tabs">
                            <button className={`tab ${mode === 'recognize' ? 'active' : ''}`} onClick={() => switchMode('recognize')}>
                                <IconScan />
                                <span>Điểm danh</span>
                            </button>
                            <button className={`tab ${mode === 'register' ? 'active' : ''}`} onClick={() => switchMode('register')}>
                                <IconReg />
                                <span>Đăng ký</span>
                            </button>
                        </div>
                    )}

                    <div className="camera-section">
                        <div className="camera-column">
                            <div className={`camera-frame ${isFocused ? 'focused' : ''}`}>
                                <Webcam
                                    ref={webcamRef}
                                    audio={false}
                                    playsInline
                                    screenshotFormat="image/jpeg"
                                    screenshotQuality={0.72}
                                    videoConstraints={{ width: 480, height: 480, facingMode }}
                                    onUserMediaError={() => {
                                        setStatus('Không thể truy cập camera. Vui lòng cấp quyền camera cho ứng dụng.');
                                        setStatusType('error');
                                    }}
                                    className={`camera-view ${facingMode === 'environment' ? 'camera-view--rear' : ''}`}
                                />
                                <canvas ref={canvasRef} className="camera-overlay" />
                                <div className="focus-ring" />
                                {isStreaming && <div className="live-indicator">LIVE</div>}
                                {!wsConnected && (
                                    <div className="camera-offline-note">Đang kết nối lại...</div>
                                )}
                            </div>

                            <div className="camera-controls">
                                <button
                                    className={`icon-btn action-btn ${isFocused ? 'active scanning' : 'primary-soft'}`}
                                    onClick={() => (isFocused ? stopScan() : startScan())}
                                    disabled={isCapturing || isTraining || isStreaming}
                                    title={isStreaming ? 'Đang điểm danh' : ((isCapturing || isTraining) ? 'Đang thu thập hoặc train dữ liệu khuôn mặt' : (isFocused ? 'Dừng quét' : 'Quét khuôn mặt'))}
                                >
                                    <IconFocus />
                                    <span>{isFocused ? 'Dừng quét' : 'Quét mặt'}</span>
                                </button>

                                {role !== 'ADMIN' && mode === 'recognize' && (
                                    <>
                                        <button
                                            className={`icon-btn action-btn ${activeSession && !isStreaming ? 'active' : 'disabled'}`}
                                            onClick={startStream}
                                            disabled={!activeSession || isStreaming}
                                            title="Bắt đầu điểm danh"
                                        >
                                            <IconPlay />
                                            <span>Bắt đầu</span>
                                        </button>
                                        {isStreaming && (
                                            <button className="icon-btn action-btn stop" onClick={stopStream} title="Dừng">
                                                <IconStop />
                                                <span>Dừng</span>
                                            </button>
                                        )}
                                    </>
                                )}

                                {role !== 'ADMIN' && mode === 'register' && (
                                    <>
                                        {activeSubjectId && (
                                            <>
                                                <div className="progress-percent-small" title="Tiến độ thu thập ảnh khuôn mặt">
                                                    {Math.min(100, Math.round((imageCount / 50) * 100))}%
                                                </div>
                                                {!isCapturing ? (
                                                    <button className="icon-btn action-btn active" onClick={startAutoCapture} title="Bắt đầu thu thập">
                                                        <IconCam />
                                                        <span>Thu ảnh</span>
                                                    </button>
                                                ) : (
                                                    <button
                                                        className="icon-btn action-btn stop"
                                                        onClick={stopCapture}
                                                        disabled={isTraining}
                                                        title={isTraining ? 'Đang train dữ liệu khuôn mặt' : 'Dừng'}
                                                    >
                                                        <IconStop />
                                                        <span>{isTraining ? 'Đang xử lý...' : 'Dừng'}</span>
                                                    </button>
                                                )}
                                                <button
                                                    className="icon-btn action-btn stop"
                                                    onClick={handleResetFace}
                                                    disabled={isCapturing || isResettingFace}
                                                    title="Xoá dữ liệu khuôn mặt"
                                                >
                                                    <IconX />
                                                    <span>Xoá</span>
                                                </button>
                                            </>
                                        )}
                                    </>
                                )}

                                <button
                                    className="icon-btn"
                                    onClick={toggleCamera}
                                    disabled={isCapturing || isTraining}
                                    title={facingMode === 'user' ? 'Chuyển sang camera sau' : 'Chuyển sang camera trước'}
                                >
                                    <IconSwitchCam />
                                </button>
                            </div>

                            {status && (
                                <div className={`status-message ${statusType}`}>
                                    {statusType === 'success' && <IconCheck />}
                                    {statusType === 'info' && <IconInfo />}
                                    {statusType === 'error' && <IconX />}
                                    <span>{status}</span>
                                </div>
                            )}

                            {result?.recognized && (
                                result.sessionName ? (
                                    <div className="attendance-success-card">
                                        <div className="attendance-success-icon"><IconCheck /></div>
                                        <div className="attendance-success-body">
                                            <div className="attendance-success-title">Điểm danh thành công</div>
                                            <div className="attendance-success-name">{result.fullName}</div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="result-card">
                                        <div className="result-card__top">
                                            <div className="result-avatar">{result.fullName?.charAt(0) || '?'}</div>
                                            <div className="result-info">
                                                <div className="result-name-row">
                                                    <div className="result-name">{result.fullName}</div>
                                                    <span className="result-verified-badge" aria-label="Đã xác thực">
                                                        <IconCheck className="result-check" />
                                                    </span>
                                                </div>
                                                <div className="result-meta">
                                                    <span className="result-meta-item">
                                                        <span className="result-meta-label">Mã SV:</span> {result.studentCode}
                                                    </span>
                                                    {((result.classNames && result.classNames.length > 0) || result.className) && (
                                                        <span className="result-meta-item">
                                                            <span className="result-meta-label">Lớp:</span> {result.classNames?.join(', ') || result.className}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="result-actions">
                                            <button className="result-rescan-btn" onClick={startScan} title="Quét người khác">
                                                <IconScan />
                                                <span>Quét lại</span>
                                            </button>
                                        </div>
                                    </div>
                                )
                            )}
                        </div>
                    </div>
                </div>

                <div className="scan-sidebar">
                    {role !== 'ADMIN' && (
                        <div className="info-row">
                            <div className="info-card">
                                <div className="info-card__title">
                                    <IconUser />
                                    <span>Sinh viên</span>
                                </div>
                                {mySubject ? (
                                    <div className="student-info">
                                        <div className="student-avatar">{initials}</div>
                                        <div className="student-details">
                                            <div className="student-name">{mySubject.fullName}</div>
                                            <div className="student-code">{mySubject.studentCode}</div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="empty-state">Chưa có thông tin</div>
                                )}
                            </div>

                            <div className="info-card">
                                <div className="info-card__title">
                                    <IconBook />
                                    <span>Lớp học</span>
                                </div>
                                {mySubject?.activeClasses?.length ? (
                                    <div className="class-info">
                                        {mySubject.activeClasses.map(c => (
                                            <div className="scan-class-item" key={c.id || c.classId}>
                                                <div className="class-name">{c.name || c.className}</div>
                                                <div className="class-code">Mã: {c.code || c.classCode}</div>
                                                {c.teacher && <div className="class-teacher">GV: {c.teacher}</div>}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="empty-state">Bạn chưa tham gia lớp nào</div>
                                )}
                            </div>
                        </div>
                    )}

                    {role !== 'ADMIN' && (
                        <div className={`session-card ${activeSession ? 'active' : 'inactive'}`}>
                            <div className="session-card__icon">
                                <IconClock />
                            </div>
                            <div className="session-card__content">
                                {openSessions.length === 0 && (
                                    <>
                                        <div className="session-status inactive">Chưa có buổi điểm danh nào</div>
                                        <div className="session-message">
                                            Hiện chưa có buổi điểm danh nào đang mở cho các lớp của bạn.
                                            Vui lòng đợi giảng viên mở buổi điểm danh.
                                        </div>
                                    </>
                                )}

                                {openSessions.length === 1 && activeSession && (
                                    <>
                                        <div className="session-status">Đang điểm danh</div>
                                        <div className="session-name">{activeSession.name}</div>
                                        <div className="session-time-info">
                                            <span className="session-time-item">
                                                <span className="session-time-label">Bắt đầu</span>
                                                <span className="session-time-value">{formatDateTime(activeSession.startTime)}</span>
                                            </span>
                                            <span className="session-time-item">
                                                <span className="session-time-label">Kết thúc</span>
                                                <span className="session-time-value">{formatDateTime(activeSession.endTime)}</span>
                                            </span>
                                        </div>
                                    </>
                                )}
                                {openSessions.length > 1 && (
                                    <>
                                        <div className="session-status">Có {openSessions.length} buổi đang mở</div>
                                        <select
                                            className="session-select"
                                            value={selectedSessionId}
                                            onChange={e => {
                                                const value = e.target.value;
                                                setSelectedSessionId(value);
                                                const s = openSessions.find(x => String(x.id) === value);
                                                if (s && new Date(s.endTime) <= new Date()) {
                                                    toast.error('Buổi điểm danh này đã hết hạn!');
                                                    setActiveSession(null);
                                                    return;
                                                }
                                                setActiveSession(s || null);
                                            }}
                                        >
                                            <option value="">— Chọn buổi điểm danh —</option>
                                            {openSessions.map(s => (
                                                <option key={s.id} value={String(s.id)}>
                                                    {s.name}
                                                </option>
                                            ))}
                                        </select>
                                        {activeSession && (
                                            <div className="session-time-info">
                                                <span className="session-time-item">
                                                    <span className="session-time-label">Bắt đầu</span>
                                                    <span className="session-time-value">{formatDateTime(activeSession.startTime)}</span>
                                                </span>
                                                <span className="session-time-item">
                                                    <span className="session-time-label">Kết thúc</span>
                                                    <span className="session-time-value">{formatDateTime(activeSession.endTime)}</span>
                                                </span>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    )}

                    {role !== 'ADMIN' && (
                        <div className="attendance-panel">
                            <div className="attendance-stats-card">
                                <div className="stats-header">
                                    <IconTrendUp />
                                    <span>Điểm chuyên cần</span>
                                </div>
                                <div className="stats-body">
                                    <div
                                        className="stats-circle"
                                        style={{
                                            background: `conic-gradient(#1976d2 0deg, #1976d2 ${attendanceStats.percent * 3.6}deg, #e9ecef ${attendanceStats.percent * 3.6}deg)`
                                        }}
                                    >
                                        <span className="stats-percent">{attendanceStats.percent}%</span>
                                    </div>
                                    <div className="stats-detail">
                                        <span className="present-label">Đã tham gia</span>
                                        <strong>{attendanceStats.present} / {attendanceStats.total} buổi</strong>
                                        <div className="progress-bar">
                                            <div className="progress-fill" style={{ width: `${attendanceStats.percent}%` }} />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="recent-attendance-card">
                                <div className="history-header">
                                    <IconCalendar />
                                    <span>Lịch sử điểm danh</span>
                                </div>
                                {recentAttendance.length === 0 ? (
                                    <div className="empty-state">Chưa có dữ liệu</div>
                                ) : (
                                    <ul className="history-list">
    {recentAttendance.map(record => {
        const st = HISTORY_STATUS_MAP[record.status] || { label: record.status, cls: 'absent' };
        return (
            <li key={record.id} className="history-item">
                <div className="history-info">
                    <span className="history-name">{record.sessionName}</span>
                    <span className="history-date">
                        {new Date(record.date).toLocaleDateString('vi-VN')}
                    </span>
                </div>
                <span className={`history-badge ${st.cls}`}>
                    {st.label}
                </span>
            </li>
        );
    })}
</ul>
                                )}
                                <button className="view-all-btn" onClick={() => window.location.href = '/attendance-history'}>
                                    Xem tất cả
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
