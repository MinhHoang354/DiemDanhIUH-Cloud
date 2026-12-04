import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import './RegisterPage.css';

function IconUser()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>; }
function IconLock()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>; }
function IconMail()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>; }
function IconPhone() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.56 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6.06 6.06l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>; }
function IconID()    { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{width:14,height:14}}><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>; }
const FULL_NAME_PATTERN = /^\p{L}+(?: +\p{L}+)*$/u;
const USERNAME_PATTERN = /^[A-Za-z0-9._@-]+$/;
const USERNAME_ERROR = 'Tên đăng nhập chỉ được chứa chữ cái không dấu, số và các ký tự . _ - @, không được có khoảng trắng.';
const isValidFullName = (value = '') => FULL_NAME_PATTERN.test(value.trim());

const emptyForm = {
    username:'', password:'', confirmPassword:'', email:'',
    fullName:'', studentCode:'',
    dateOfBirth:'', phone:'', address:'',
};

const F = ({ label, icon, span2, children }) => (
    <div className={`reg-field${span2 ? ' reg-span2' : ''}`}>
        <label className="reg-label">{label}</label>
        {icon ? (
            <div className="reg-input-wrap">
                <span className="reg-input-icon">{icon}</span>
                {children}
            </div>
        ) : children}
    </div>
);

export default function RegisterPage() {
    const [accountType, setAccountType] = useState('STUDENT');
    const [form,    setForm]    = useState({ ...emptyForm });
    const [error,   setError]   = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    // ── State cho luồng liên kết hồ sơ có sẵn ──
    const [linkExisting,    setLinkExisting]    = useState(false);
    const [subjectSearch,   setSubjectSearch]   = useState('');
    const [subjectOptions,  setSubjectOptions]  = useState([]);
    const [selectedSubject, setSelectedSubject] = useState(null);
    const [codeSent,        setCodeSent]        = useState(false);
    const [code,            setCode]            = useState('');
    const [verifyToken,     setVerifyToken]     = useState('');
    const [verified,        setVerified]        = useState(false);
    const [sendingCode,     setSendingCode]     = useState(false);
    const [verifyingCode,   setVerifyingCode]   = useState(false);

    // ── State cho luồng xác nhận email (chỉ khi KHÔNG liên kết hồ sơ có sẵn) ──
    const [emailCodeSent,      setEmailCodeSent]      = useState(false);
    const [emailCode,          setEmailCode]          = useState('');
    const [emailVerifyToken,   setEmailVerifyToken]   = useState('');
    const [emailVerified,      setEmailVerified]      = useState(false);
    const [verifiedEmailValue, setVerifiedEmailValue] = useState('');
    const [sendingEmailCode,   setSendingEmailCode]   = useState(false);
    const [verifyingEmailCode, setVerifyingEmailCode] = useState(false);

    // ── Tìm sinh viên chưa liên kết (debounce 300ms) ──
    useEffect(() => {
        if (!linkExisting) return;
        const t = setTimeout(() => {
            api.get('/subject-link/unlinked', { params: { search: subjectSearch } })
                .then(r => setSubjectOptions(r.data ?? []))
                .catch(() => setSubjectOptions([]));
        }, 300);
        return () => clearTimeout(t);
    }, [linkExisting, subjectSearch]);

    const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

    const resetLinkState = () => {
        setSelectedSubject(null);
        setCodeSent(false);
        setCode('');
        setVerifyToken('');
        setVerified(false);
        setSubjectOptions([]);
        setSubjectSearch('');
    };

    const resetEmailVerifyState = () => {
        setEmailCodeSent(false);
        setEmailCode('');
        setEmailVerifyToken('');
        setEmailVerified(false);
        setVerifiedEmailValue('');
    };

    const toggleLinkMode = () => {
        setLinkExisting(v => {
            const next = !v;
            if (next) {
                // Liên kết hồ sơ có sẵn -> hồ sơ đã có email rồi, không cần nhập/ xác nhận email nữa
                set('email', '');
                resetEmailVerifyState();
            }
            return next;
        });
        resetLinkState();
        setError(''); setSuccess('');
    };

    const pickSubject = (s) => {
        setSelectedSubject(s);
        setCodeSent(false);
        setVerified(false);
        setCode('');
        setVerifyToken('');
    };

    const setEmail = (v) => {
        set('email', v);
        if (v !== verifiedEmailValue) resetEmailVerifyState();
    };

    const handleSendCode = async () => {
        if (!selectedSubject) { setError('Vui lòng chọn sinh viên cần liên kết!'); return; }
        setSendingCode(true); setError(''); setSuccess('');
        try {
            await api.post('/subject-link/send-code', { subjectId: selectedSubject.id });
            setCodeSent(true);
            setSuccess('Đã gửi mã xác nhận về email của sinh viên này!');
        } catch (e) {
            setError(e.response?.data?.message || 'Gửi mã thất bại!');
        }
        setSendingCode(false);
    };

    const handleVerifyCode = async () => {
        if (!code.trim()) { setError('Vui lòng nhập mã xác nhận!'); return; }
        setVerifyingCode(true); setError(''); setSuccess('');
        try {
            const res = await api.post('/subject-link/verify-code', {
                subjectId: selectedSubject.id,
                code,
            });
            setVerifyToken(res.data.token);
            setVerified(true);
            setSuccess('Xác nhận thành công! Bạn có thể hoàn tất đăng ký.');
        } catch (e) {
            setError(e.response?.data?.message || 'Mã không đúng hoặc đã hết hạn!');
        }
        setVerifyingCode(false);
    };

    const handleSendEmailCode = async () => {
        if (!form.fullName?.trim()) { setError('Họ tên không được để trống!'); return; }
        if (!isValidFullName(form.fullName)) { setError('Họ và tên chỉ được chứa chữ và khoảng trắng.'); return; }
        if (!form.email?.trim()) { setError('Vui lòng nhập email!'); return; }
        setSendingEmailCode(true); setError(''); setSuccess('');
        try {
            await api.post('/subject-link/send-code-email', { email: form.email, fullName: form.fullName });
            setEmailCodeSent(true);
            setSuccess('Đã gửi mã xác nhận về email của bạn!');
        } catch (e) {
            setError(e.response?.data?.message || 'Gửi mã thất bại!');
        }
        setSendingEmailCode(false);
    };

    const handleVerifyEmailCode = async () => {
        if (!emailCode.trim()) { setError('Vui lòng nhập mã xác nhận!'); return; }
        setVerifyingEmailCode(true); setError(''); setSuccess('');
        try {
            const res = await api.post('/subject-link/verify-code-email', { email: form.email, code: emailCode });
            setEmailVerifyToken(res.data.token);
            setEmailVerified(true);
            setVerifiedEmailValue(form.email);
            setSuccess('Xác nhận email thành công!');
        } catch (e) {
            setError(e.response?.data?.message || 'Mã không đúng hoặc đã hết hạn!');
        }
        setVerifyingEmailCode(false);
    };

    const handleSubmit = async e => {
        e.preventDefault();
        setError(''); setSuccess('');

        const username = form.username?.trim() || '';
        if (!username) { setError('Username không được để trống!'); return; }
        if (!USERNAME_PATTERN.test(username)) { setError(USERNAME_ERROR); return; }
        if (!form.password?.trim()) { setError('Mật khẩu không được để trống!'); return; }
        if (form.password.length < 6) { setError('Mật khẩu phải ít nhất 6 ký tự!'); return; }
        if (form.password !== form.confirmPassword) { setError('Mật khẩu xác nhận không khớp!'); return; }

        if (accountType === 'TEACHER') {
            if (!form.fullName?.trim()) { setError('Họ tên giảng viên không được để trống!'); return; }
            if (!isValidFullName(form.fullName)) { setError('Họ và tên chỉ được chứa chữ và khoảng trắng.'); return; }
            setLoading(true);
            try {
                await api.post('/auth/register-teacher', {
                    username,
                    password: form.password,
                    fullName: form.fullName.trim(),
                    email: form.email?.trim() || null,
                });
                setSuccess('Đăng ký tài khoản giảng viên thành công! Đang chuyển đến trang đăng nhập...');
                setTimeout(() => navigate('/login'), 900);
            } catch (err) {
                setError(err.response?.data?.message || 'Đăng ký giảng viên thất bại!');
            }
            setLoading(false);
            return;
        }

        let payload = { username, password: form.password, email: null };

        if (linkExisting) {
            if (!selectedSubject) { setError('Vui lòng chọn sinh viên cần liên kết!'); return; }
            if (!verified) { setError('Vui lòng xác nhận mã gửi về email trước!'); return; }
            payload.linkSubjectId = selectedSubject.id;
            payload.linkVerificationToken = verifyToken;
        } else {
            if (!form.fullName?.trim()) { setError('Họ tên không được để trống!'); return; }
            if (!isValidFullName(form.fullName)) { setError('Họ và tên chỉ được chứa chữ và khoảng trắng.'); return; }
            if (!form.studentCode?.trim()) { setError('Mã sinh viên không được để trống!'); return; }
            if (!/^\d{8}$/.test(form.studentCode.trim())) { setError('Mã sinh viên phải gồm đúng 8 chữ số!'); return; }
            if (form.phone && !/^[0-9]+$/.test(form.phone)) { setError('Số điện thoại chỉ được chứa chữ số!'); return; }
            const email = form.email?.trim() || '';
            if (email && (!emailVerified || verifiedEmailValue !== form.email)) {
                setError('Vui lòng xác nhận mã gửi về email trước!'); return;
            }
            payload = {
                ...payload,
                email: email || null,
                fullName: form.fullName.trim(),
                studentCode: form.studentCode.trim(),
                dateOfBirth: form.dateOfBirth || null,
                phone: form.phone || null,
                address: form.address || null,
                emailVerificationToken: email ? emailVerifyToken : null,
            };
        }

        setLoading(true);
        try {
            await api.post('/auth/register', payload);
            setSuccess('Đăng ký thành công! Đang chuyển đến trang đăng nhập...');
            setTimeout(() => navigate('/login'), 900);
        } catch (err) {
            setError(err.response?.data?.message || 'Đăng ký thất bại!');
        }
        setLoading(false);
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
                <h1 className="reg-left__headline">HỆ THỐNG<br/>ĐIỂM DANH<br/>BẰNG NHẬN DIỆN<br/>KHUÔN MẶT</h1>
                <p className="reg-left__sub">
                    Tạo tài khoản để đăng ký khuôn mặt và tham gia các buổi điểm danh
                </p>
            </div>

            {/* Right */}
            <div className="reg-right">
                <form className="reg-card" onSubmit={handleSubmit}>

                    {/* Header */}
                    <div className="reg-card__header">
                        <h2 className="reg-card__title">
                            {accountType === 'TEACHER' ? 'Đăng ký tài khoản Giảng viên' : 'Đăng ký tài khoản Sinh viên'}
                        </h2>
                        <p className="reg-card__sub">Chọn loại tài khoản và điền đầy đủ thông tin</p>
                        <div className="reg-role-tabs" role="tablist">
                            <button
                                type="button"
                                className={`reg-role-tab${accountType === 'STUDENT' ? ' active' : ''}`}
                                onClick={() => { setAccountType('STUDENT'); setError(''); setSuccess(''); }}
                            >
                                Sinh viên
                            </button>
                            <button
                                type="button"
                                className={`reg-role-tab${accountType === 'TEACHER' ? ' active' : ''}`}
                                onClick={() => { setAccountType('TEACHER'); setLinkExisting(false); setError(''); setSuccess(''); }}
                            >
                                Giảng viên
                            </button>
                        </div>
                    </div>

                    {error   && <div className="reg-error"   style={{ marginBottom:16 }}>{error}</div>}
                    {success && <div className="reg-success" style={{ marginBottom:16 }}>{success}</div>}

                    {accountType === 'TEACHER' ? (
                        <div className="reg-body">
                            <div className="reg-col">
                                <div className="reg-col__title">Thông tin tài khoản</div>
                                <div className="reg-grid">
                                    <F label="Tên đăng nhập *" icon={<IconUser />} span2>
                                        <input className="reg-input" placeholder="VD: gv_nguyenvana"
                                            value={form.username} onChange={e => set('username', e.target.value)}
                                            autoComplete="username"/>
                                    </F>
                                    <F label="Mật khẩu * (≥ 6 ký tự)" icon={<IconLock />}>
                                        <input className="reg-input" type="password" placeholder="••••••"
                                            value={form.password} onChange={e => set('password', e.target.value)}/>
                                    </F>
                                    <F label="Xác nhận mật khẩu *" icon={<IconLock />}>
                                        <input className="reg-input" type="password" placeholder="••••••"
                                            value={form.confirmPassword} onChange={e => set('confirmPassword', e.target.value)}/>
                                    </F>
                                </div>
                            </div>
                            <div className="reg-col-divider"/>
                            <div className="reg-col">
                                <div className="reg-col__title">Thông tin giảng viên</div>
                                <div className="reg-grid">
                                    <div className="reg-info reg-span2">
                                        Tài khoản giảng viên có quyền tạo lớp học, cấp mã tham gia, mở buổi điểm danh, quản lý lịch học và xuất báo cáo Excel.
                                    </div>
                                    <F label="Họ và tên giảng viên *" icon={<IconUser />} span2>
                                        <input className="reg-input" placeholder="VD: Nguyễn Văn A"
                                            value={form.fullName} onChange={e => set('fullName', e.target.value)}/>
                                    </F>
                                    <F label="Email liên hệ (không bắt buộc)" icon={<IconMail />} span2>
                                        <input className="reg-input" type="email" placeholder="giangvien@iuh.edu.vn"
                                            value={form.email} onChange={e => set('email', e.target.value)}/>
                                    </F>
                                </div>
                            </div>
                        </div>
                    ) : (
                    /* 2-column body */
                    <div className="reg-body">

                        {/* ── Cột trái: Tài khoản ── */}
                        <div className="reg-col">
                            <div className="reg-col__title">Thông tin tài khoản</div>
                            <div className="reg-grid">
                                <F label="Username (Tên đăng nhập) *" icon={<IconUser />} span2>
                                    <input className="reg-input" placeholder="VD: Hoang2266, sv_22662381, 22662381@iuh"
                                        value={form.username} onChange={e => set('username', e.target.value)}
                                        autoComplete="username"/>
                                </F>

                                <F label="Mật khẩu * (≥ 6 ký tự)" icon={<IconLock />}>
                                    <input className="reg-input" type="password" placeholder="••••••"
                                        value={form.password} onChange={e => set('password', e.target.value)}/>
                                </F>

                                <F label="Xác nhận mật khẩu *" icon={<IconLock />}>
                                    <input className="reg-input" type="password" placeholder="••••••"
                                        value={form.confirmPassword} onChange={e => set('confirmPassword', e.target.value)}/>
                                </F>

                                {/* Email chỉ hiện khi KHÔNG liên kết hồ sơ có sẵn (hồ sơ có sẵn đã có email rồi) */}
                                {!linkExisting && (
                                    <div className="reg-field reg-span2">
                                        <label className="reg-label">Email (không bắt buộc)</label>
                                        <div className="reg-input-wrap">
                                            <span className="reg-input-icon"><IconMail /></span>
                                            <input className="reg-input" type="email" placeholder="email@example.com"
                                                value={form.email} onChange={e => setEmail(e.target.value)}
                                                disabled={emailVerified}/>
                                        </div>

                                        {form.email?.trim() && !emailVerified && (
                                            <div className="reg-code-row" style={{ marginTop: 8 }}>
                                                {!emailCodeSent ? (
                                                    <button type="button" className="reg-btn-secondary"
                                                        onClick={handleSendEmailCode} disabled={sendingEmailCode}>
                                                        {sendingEmailCode ? 'Đang gửi...' : 'Gửi mã xác nhận'}
                                                    </button>
                                                ) : (
                                                    <>
                                                        <input className="reg-input no-icon" placeholder="Nhập mã 6 số..."
                                                            value={emailCode} onChange={e => setEmailCode(e.target.value)} maxLength={6}/>
                                                        <button type="button" className="reg-btn-secondary"
                                                            onClick={handleVerifyEmailCode} disabled={verifyingEmailCode}>
                                                            {verifyingEmailCode ? 'Đang xác nhận...' : 'Xác nhận'}
                                                        </button>
                                                        <button type="button" className="reg-link-resend"
                                                            onClick={handleSendEmailCode} disabled={sendingEmailCode}>
                                                            Gửi lại mã
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        )}

                                        {emailVerified && (
                                            <div className="reg-verified-badge" style={{ marginTop: 8 }}>
                                                Email đã được xác nhận
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Divider */}
                        <div className="reg-col-divider"/>

                        {/* ── Cột phải: Sinh viên ── */}
                        <div className="reg-col">
                            <div className="reg-col__title">Thông tin sinh viên</div>

                            <label className="reg-checkbox-row">
                                <input type="checkbox" checked={linkExisting} onChange={toggleLinkMode} />
                                <span>Tôi đã có hồ sơ sinh viên được admin tạo sẵn, muốn liên kết</span>
                            </label>

                            {linkExisting ? (
                                <div className="reg-grid">
                                    <div className="reg-info reg-span2">
                                        Chọn đúng hồ sơ của bạn, hệ thống sẽ gửi mã xác nhận về email đã đăng ký với hồ sơ đó. Email này sẽ tự động được dùng cho tài khoản của bạn.
                                    </div>

                                    {!selectedSubject && (
                                        <div className="reg-field reg-span2">
                                            <label className="reg-label">Tìm hồ sơ sinh viên</label>
                                            <input className="reg-input no-icon" placeholder="Nhập tên hoặc mã sinh viên..."
                                                value={subjectSearch} onChange={e => setSubjectSearch(e.target.value)} />
                                        </div>
                                    )}

                                    {subjectOptions.length > 0 && !selectedSubject && (
                                        <div className="reg-subject-list reg-span2">
                                            {subjectOptions.map(s => (
                                                <div key={s.id} className="reg-subject-item" onClick={() => pickSubject(s)}>
                                                    <div>
                                                        <strong>{s.fullName}</strong>
                                                        <span> · {s.studentCode}</span>
                                                        {s.classNames?.length > 0 && <span> · {s.classNames.join(", ")}</span>}
                                                    </div>
                                                    <div style={{ fontSize: 11, color: '#8a9bb0' }}>{s.email}</div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {subjectOptions.length === 0 && subjectSearch && !selectedSubject && (
                                        <div className="reg-span2" style={{ fontSize: 12, color: '#b0bec5' }}>
                                            Không tìm thấy hồ sơ phù hợp
                                        </div>
                                    )}

                                    {selectedSubject && (
                                        <div className="reg-selected-subject reg-span2">
                                            <div>
                                                <strong>{selectedSubject.fullName}</strong> · {selectedSubject.studentCode}
                                                <div style={{ fontSize: 11, color: '#8a9bb0' }}>{selectedSubject.email}</div>
                                            </div>
                                            <button type="button" className="reg-link-change" onClick={() => pickSubject(null)}>
                                                Đổi
                                            </button>
                                        </div>
                                    )}

                                    {selectedSubject && !verified && (
                                        <div className="reg-code-row reg-span2">
                                            {!codeSent ? (
                                                <button type="button" className="reg-btn-secondary"
                                                    onClick={handleSendCode} disabled={sendingCode}>
                                                    {sendingCode ? 'Đang gửi...' : 'Gửi mã xác nhận'}
                                                </button>
                                            ) : (
                                                <>
                                                    <input className="reg-input no-icon" placeholder="Nhập mã 6 số..."
                                                        value={code} onChange={e => setCode(e.target.value)} maxLength={6} />
                                                    <button type="button" className="reg-btn-secondary"
                                                        onClick={handleVerifyCode} disabled={verifyingCode}>
                                                        {verifyingCode ? 'Đang xác nhận...' : 'Xác nhận'}
                                                    </button>
                                                    <button type="button" className="reg-link-resend"
                                                        onClick={handleSendCode} disabled={sendingCode}>
                                                        Gửi lại mã
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    )}

                                    {verified && (
                                        <div className="reg-verified-badge reg-span2">
                                            Đã xác nhận liên kết thành công
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="reg-grid">
                                    <div className="reg-info reg-span2">
                                        Thông tin này liên kết tài khoản với hồ sơ sinh viên. Sau đăng ký, bạn có thể tự đăng ký khuôn mặt để điểm danh.
                                    </div>

                                    <F label="Họ và tên *" icon={<IconUser />} span2>
                                        <input className="reg-input" placeholder="Nguyễn Văn A"
                                            value={form.fullName} onChange={e => set('fullName', e.target.value)}/>
                                    </F>

                                    <F label="Mã sinh viên *" icon={<IconID />}>
                                        <input className="reg-input" placeholder="VD: 22662381" maxLength={8} inputMode="numeric"
                                            value={form.studentCode} onChange={e => set('studentCode', e.target.value)}/>
                                    </F>

                                    <F label="Số điện thoại" icon={<IconPhone />}>
                                        <input className="reg-input" placeholder="Nhập số điện thoại..."
                                            value={form.phone} onChange={e => set('phone', e.target.value)}/>
                                    </F>

                                    <div className="reg-field">
                                        <label className="reg-label">Ngày sinh</label>
                                        <input className="reg-input no-icon" type="date"
                                            value={form.dateOfBirth} onChange={e => set('dateOfBirth', e.target.value)}/>
                                    </div>

                                    <F label="Địa chỉ" span2>
                                        <input className="reg-input no-icon" placeholder="Số nhà, đường, quận, tỉnh..."
                                            value={form.address} onChange={e => set('address', e.target.value)}/>
                                    </F>
                                </div>
                            )}
                        </div>
                    </div>
                    )}

                    {/* Footer row: link + button */}
                    <div className="reg-footer-row">
                        <p className="reg-footer-link">
                            Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
                        </p>
                        <button type="submit" className="reg-btn"
                            disabled={
                                loading ||
                                (accountType === 'STUDENT' && linkExisting && !verified) ||
                                (accountType === 'STUDENT' && !linkExisting && form.email?.trim() && !emailVerified)
                            }>
                            {loading ? 'Đang đăng ký...' : (accountType === 'TEACHER' ? 'Tạo tài khoản Giảng viên' : 'Tạo tài khoản')}
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
}
