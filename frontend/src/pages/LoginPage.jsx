import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import { saveAuthSession } from '../utils/authSession';
import { getApiOrigin, setSavedServerOrigin } from '../utils/serverConfig';
import './LoginPage.css';

function IconUser() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }}>
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
        </svg>
    );
}

function IconLock() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }}>
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        </svg>
    );
}

export default function LoginPage() {
    const [form,    setForm]    = useState({ username: '', password: '' });
    const [showPwd, setShowPwd] = useState(false);
    const [error,   setError]   = useState('');
    const [loading, setLoading] = useState(false);
    const [showServerCfg, setShowServerCfg] = useState(false);
    const [serverInput, setServerInput] = useState(() => getApiOrigin());
    const [serverMsg, setServerMsg] = useState('');
    const navigate = useNavigate();

    const handleSaveServer = () => {
        const saved = setSavedServerOrigin(serverInput);
        setServerInput(saved || getApiOrigin());
        setServerMsg(`Đã lưu: ${saved || getApiOrigin()}`);
    };

    const handleSubmit = async e => {
        e.preventDefault();
        const username = form.username.trim();
        if (!username || !form.password) {
            setError('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
            return;
        }
        setError('');
        setLoading(true);
        try {
            const res = await api.post('/auth/login', { username, password: form.password });
            saveAuthSession(res.data);
            api.get('/face/warmup').catch(() => {});
            navigate('/home');
        } catch (err) {
            if (!err.response) {
                setError('Không thể kết nối máy chủ. Vui lòng thử lại sau vài giây.');
            } else {
                setError(err.response?.data?.message || 'Sai tên đăng nhập hoặc mật khẩu!');
            }
        }
        setLoading(false);
    };

    return (
        <div className="login-page">

            {/* ── Left branding ── */}
            <div className="login-left">
                <div className="login-left__logo">
                    <div className="login-left__logo-icon">
                        <img src="/iuh-logo.png" alt="Logo IUH" />
                    </div>
                    <span className="login-left__logo-text">Hệ thống điểm danh IUH</span>
                </div>

                <h1 className="login-left__headline">
                    HỆ THỐNG<br/>ĐIỂM DANH<br/>BẰNG NHẬN DIỆN<br/>KHUÔN MẶT
                </h1>

                <p className="login-left__sub">
                    Đăng nhập để điểm danh, quản lý lớp học, theo dõi lịch và xem lại kết quả.
                </p>

            </div>

            {/* ── Right form ── */}
            <div className="login-right">
                <div className="login-card">
                    <div className="login-mobile-brand">
                        <img src="/iuh-logo.png" alt="Logo IUH" />
                        <div>
                            <div className="login-mobile-brand__name">Hệ thống điểm danh IUH</div>
                            <div className="login-mobile-brand__sub">Cổng giảng viên & sinh viên</div>
                        </div>
                    </div>

                    <h2 className="login-card__title">Chào mừng trở lại</h2>
                    <p className="login-card__sub">Đăng nhập bằng tài khoản sinh viên hoặc giảng viên</p>

                    {error && (
                        <div className="login-error">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleSubmit}>
                        <div className="login-field">
                            <label className="login-label">Tên đăng nhập hoặc email</label>
                            <div className="login-input-wrap">
                                <span className="login-input-icon"><IconUser /></span>
                                <input
                                    className="login-input"
                                    placeholder="Nhập tên đăng nhập hoặc email..."
                                    value={form.username}
                                    onChange={e => setForm({ ...form, username: e.target.value })}
                                    autoComplete="username"
                                    required
                                />
                            </div>
                        </div>

                        <div className="login-field">
                            <label className="login-label">Mật khẩu</label>
                            <div className="login-input-wrap">
                                <span className="login-input-icon"><IconLock /></span>
                                <input
                                    className="login-input login-input--pwd"
                                    type={showPwd ? 'text' : 'password'}
                                    placeholder="Nhập mật khẩu..."
                                    value={form.password}
                                    onChange={e => setForm({ ...form, password: e.target.value })}
                                    autoComplete="current-password"
                                    required
                                />
                                <button
                                    type="button"
                                    className="login-pwd-toggle"
                                    onClick={() => setShowPwd(v => !v)}
                                    tabIndex={-1}
                                    aria-label={showPwd ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                >
                                    {showPwd ? 'Ẩn' : 'Hiện'}
                                </button>
                            </div>
                            <div style={{ textAlign: 'right', marginTop: 6 }}>
                                <Link to="/forgot-password" className="login-forgot-link">
                                    Quên mật khẩu?
                                </Link>
                            </div>
                        </div>

                        <button type="submit" className="login-btn" disabled={loading}>
                            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                        </button>
                    </form>

                    <p className="login-footer">
                        Chưa có tài khoản? <Link to="/register">Đăng ký Sinh viên / Giảng viên</Link>
                    </p>

                    {process.env.REACT_APP_COMMERCIAL !== '1' && (
                        <div className="login-server-wrap">
                            <button
                                type="button"
                                className="login-server-toggle"
                                onClick={() => { setShowServerCfg(v => !v); setServerMsg(''); }}
                            >
                                Cấu hình máy chủ
                            </button>
                            {showServerCfg && (
                                <div className="login-server-box">
                                    <input
                                        className="login-server-input"
                                        value={serverInput}
                                        onChange={e => setServerInput(e.target.value)}
                                        placeholder="http://192.168.1.28:8080"
                                    />
                                    <button type="button" className="login-server-save" onClick={handleSaveServer}>
                                        Lưu
                                    </button>
                                    {serverMsg && <div className="login-server-msg">{serverMsg}</div>}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
