import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import './RegisterPage.css';

function IconUser()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>; }
function IconLock()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>; }

export default function ForgotPasswordPage() {
    const navigate = useNavigate();

    const [step, setStep] = useState(1); // 1: nhập username, 2: nhập mã, 3: đặt mật khẩu mới
    const [username, setUsername] = useState('');
    const [maskedEmail, setMaskedEmail] = useState('');

    const [code, setCode] = useState('');
    const [resetToken, setResetToken] = useState('');

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [loadingSend, setLoadingSend] = useState(false);
    const [loadingVerify, setLoadingVerify] = useState(false);
    const [loadingReset, setLoadingReset] = useState(false);

    const handleSendCode = async (e) => {
        e.preventDefault();
        if (!username.trim()) { setError('Vui lòng nhập tên đăng nhập!'); return; }
        setError(''); setSuccess(''); setLoadingSend(true);
        try {
            const res = await api.post('/password-reset/send-code', { username });
            setMaskedEmail(res.data.maskedEmail || '');
            setSuccess('Đã gửi mã xác nhận về email đã đăng ký!');
            setStep(2);
        } catch (err) {
            setError(err.response?.data?.message || 'Gửi mã thất bại!');
        }
        setLoadingSend(false);
    };

    const handleVerifyCode = async (e) => {
        e.preventDefault();
        if (!code.trim()) { setError('Vui lòng nhập mã xác nhận!'); return; }
        setError(''); setSuccess(''); setLoadingVerify(true);
        try {
            const res = await api.post('/password-reset/verify-code', { username, code });
            setResetToken(res.data.token);
            setSuccess('Xác nhận thành công! Hãy đặt mật khẩu mới.');
            setStep(3);
        } catch (err) {
            setError(err.response?.data?.message || 'Mã không đúng hoặc đã hết hạn!');
        }
        setLoadingVerify(false);
    };

    const handleResendCode = async () => {
        setError(''); setSuccess(''); setLoadingSend(true);
        try {
            const res = await api.post('/password-reset/send-code', { username });
            setMaskedEmail(res.data.maskedEmail || '');
            setCode('');
            setSuccess('Đã gửi lại mã xác nhận!');
        } catch (err) {
            setError(err.response?.data?.message || 'Gửi mã thất bại!');
        }
        setLoadingSend(false);
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        if (!newPassword.trim()) { setError('Vui lòng nhập mật khẩu mới!'); return; }
        if (newPassword.length < 6) { setError('Mật khẩu mới phải ít nhất 6 ký tự!'); return; }
        if (newPassword !== confirmPassword) { setError('Xác nhận mật khẩu không khớp!'); return; }

        setError(''); setSuccess(''); setLoadingReset(true);
        try {
            await api.post('/password-reset/reset', {
                token: resetToken,
                newPassword,
                confirmPassword,
            });
            setSuccess('Đặt lại mật khẩu thành công! Đang chuyển đến trang đăng nhập...');
            setTimeout(() => navigate('/login'), 900);
        } catch (err) {
            setError(err.response?.data?.message || 'Đặt lại mật khẩu thất bại!');
        }
        setLoadingReset(false);
    };

    return (
        <div className="reg-page">

            {/* Left branding */}
            <div className="reg-left">
                <div className="reg-left__logo">
                    <div className="reg-left__logo-icon">
                        <img src="/iuh-logo.png" alt="Logo IUH" />
                    </div>
                    <span className="reg-left__logo-text">Hệ thống điểm danh IUH</span>
                </div>
                <h1 className="reg-left__headline">Khôi phục<br/>mật khẩu<br/>của bạn</h1>
            </div>

            {/* Right */}
            <div className="reg-right">
                <div className="reg-card">

                    <div className="reg-card__header">
                        <h2 className="reg-card__title">Quên mật khẩu</h2>
                        <p className="reg-card__sub">
                            {step === 1 && 'Nhập tên đăng nhập để nhận mã xác nhận qua email'}
                            {step === 2 && 'Nhập mã xác nhận đã gửi về email của bạn'}
                            {step === 3 && 'Đặt mật khẩu mới cho tài khoản'}
                        </p>
                    </div>

                    {error   && <div className="reg-error"   style={{ marginBottom:16 }}>{error}</div>}
                    {success && <div className="reg-success" style={{ marginBottom:16 }}>{success}</div>}

                    {/* Bước 1: nhập username */}
                    {step === 1 && (
                        <form onSubmit={handleSendCode}>
                            <div className="reg-field" style={{ marginBottom: 20 }}>
                                <label className="reg-label">Tên đăng nhập *</label>
                                <div className="reg-input-wrap">
                                    <span className="reg-input-icon"><IconUser /></span>
                                    <input className="reg-input" placeholder="Nhập tên đăng nhập..."
                                        value={username} onChange={e => setUsername(e.target.value)}
                                        autoComplete="username"/>
                                </div>
                            </div>
                            <button type="submit" className="reg-btn" disabled={loadingSend} style={{ width: '100%' }}>
                                {loadingSend ? 'Đang gửi...' : 'Gửi mã xác nhận'}
                            </button>
                        </form>
                    )}

                    {/* Bước 2: nhập mã */}
                    {step === 2 && (
                        <form onSubmit={handleVerifyCode}>
                            {maskedEmail && (
                                <div className="reg-info" style={{ marginBottom: 16 }}>
                                    Mã xác nhận đã được gửi về <strong>{maskedEmail}</strong>
                                </div>
                            )}
                            <div className="reg-field" style={{ marginBottom: 12 }}>
                                <label className="reg-label">Mã xác nhận *</label>
                                <input className="reg-input no-icon" placeholder="Nhập mã 6 số..."
                                    value={code} onChange={e => setCode(e.target.value)} maxLength={6}/>
                            </div>
                            <button type="submit" className="reg-btn" disabled={loadingVerify} style={{ width: '100%', marginBottom: 10 }}>
                                {loadingVerify ? 'Đang xác nhận...' : 'Xác nhận mã'}
                            </button>
                            <button type="button" className="reg-link-resend" onClick={handleResendCode} disabled={loadingSend}>
                                Gửi lại mã
                            </button>
                        </form>
                    )}

                    {/* Bước 3: đặt mật khẩu mới */}
                    {step === 3 && (
                        <form onSubmit={handleResetPassword}>
                            <div className="reg-field" style={{ marginBottom: 16 }}>
                                <label className="reg-label">Mật khẩu mới * (≥ 6 ký tự)</label>
                                <div className="reg-input-wrap">
                                    <span className="reg-input-icon"><IconLock /></span>
                                    <input className="reg-input" type="password" placeholder="••••••"
                                        value={newPassword} onChange={e => setNewPassword(e.target.value)}/>
                                </div>
                            </div>
                            <div className="reg-field" style={{ marginBottom: 20 }}>
                                <label className="reg-label">Xác nhận mật khẩu mới *</label>
                                <div className="reg-input-wrap">
                                    <span className="reg-input-icon"><IconLock /></span>
                                    <input className="reg-input" type="password" placeholder="••••••"
                                        value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}/>
                                </div>
                            </div>
                            <button type="submit" className="reg-btn" disabled={loadingReset} style={{ width: '100%' }}>
                                {loadingReset ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
                            </button>
                        </form>
                    )}

                    <p className="reg-footer-link" style={{ marginTop: 20, textAlign: 'center' }}>
                        <Link to="/login">← Quay lại đăng nhập</Link>
                    </p>

                </div>
            </div>
        </div>
    );
}