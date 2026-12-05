import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from './Header';
import Footer from './Footer';
import OverflowMarqueeText from './OverflowMarqueeText';
import api from '../api/axios';
import { useToast } from './Toast';
import { clearAuthStorage, getAuthEmail, getAuthFullName, getAuthRole, getAuthUsername, isRootAdmin } from '../utils/authSession';
import { getApiOrigin } from '../utils/serverConfig';
import { IconCameraSm } from './ActionIcons';
import './Profile.css';

const avatarSrc = (url) => (url ? (url.startsWith('http') ? url : `${getApiOrigin()}${url}`) : null);

const EMPTY_PASSWORD = { oldPassword: '', newPassword: '', confirmPassword: '' };

function Row({ label, value }) {
  return (
    <div className="profile-readonly-row">
      <span>{label}</span>
      <strong>{value || '—'}</strong>
    </div>
  );
}

export default function Profile() {
  const toast = useToast();
  const navigate = useNavigate();
  const avatarInputRef = useRef(null);
  const [account, setAccount] = useState({
    username: getAuthUsername() || 'User',
    fullName: getAuthFullName() || '',
    email: getAuthEmail() || '',
    role: getAuthRole() || 'USER',
  });
  const [subject, setSubject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [pwMode, setPwMode] = useState(false);
  const [pwForm, setPwForm] = useState(EMPTY_PASSWORD);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const userRes = await api.get('/users/me/info');
        const nextRole = userRes.data?.role || account.role;
        if (!cancelled) {
          const next = {
            username: userRes.data?.username || account.username,
            fullName: userRes.data?.fullName || account.fullName || '',
            email: userRes.data?.email || '',
            role: nextRole,
          };
          setAccount(next);
          sessionStorage.setItem('username', next.username);
          sessionStorage.setItem('fullName', next.fullName);
          sessionStorage.setItem('email', next.email);
        }
        if (nextRole !== 'ADMIN') {
          try {
            const subjectRes = await api.get('/subjects/me');
            if (!cancelled) setSubject(subjectRes.data);
          } catch (err) {
            if (err.response?.status !== 404 && !cancelled) {
              toast.error(err.response?.data?.message || 'Không tải được hồ sơ sinh viên.');
            }
          }
        }
      } catch (err) {
        if (!cancelled) toast.error(err.response?.data?.message || 'Không tải được thông tin tài khoản.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initials = account.username.slice(0, 2).toUpperCase();
  const classes = Array.isArray(subject?.activeClasses) ? subject.activeClasses : [];

  async function uploadAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !subject?.id) return;
    const fd = new FormData();
    fd.append('file', file);
    setAvatarUploading(true);
    try {
      const res = await api.post(`/subjects/${subject.id}/avatar`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSubject(prev => ({ ...prev, avatarUrl: res.data?.avatarUrl || res.data?.url || prev?.avatarUrl }));
      toast.success('Đã cập nhật ảnh đại diện.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cập nhật ảnh đại diện thất bại.');
    } finally {
      setAvatarUploading(false);
    }
  }

  async function submitPassword(event) {
    event.preventDefault();
    setPwError('');
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setPwSaving(true);
    try {
      await api.put('/users/change-password', pwForm);
      toast.success('Đổi mật khẩu thành công. Vui lòng đăng nhập lại.');
      clearAuthStorage();
      setPwForm(EMPTY_PASSWORD);
      setPwMode(false);
      navigate('/login', { replace: true });
    } catch (err) {
      setPwError(err.response?.data?.message || 'Đổi mật khẩu thất bại.');
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <div className="profile-page">
      <Header />
      <main className="profile-page__main">
        <div className="profile-page__heading">
          <h1>Hồ sơ cá nhân</h1>
          <p>Thông tin sinh viên là dữ liệu chính thức. Nếu cần điều chỉnh, vui lòng liên hệ quản trị viên.</p>
        </div>

        {loading ? <div className="profile-card">Đang tải...</div> : (
          <div className="profile-grid">
            <section className="profile-card profile-card--account">
              <div
                className={`profile-avatar-wrap ${!subject ? 'profile-avatar-wrap--readonly' : ''}`}
                onClick={() => subject && !avatarUploading && avatarInputRef.current?.click()}
                title={subject ? 'Đổi ảnh đại diện' : undefined}
              >
                {subject?.avatarUrl
                  ? <img src={avatarSrc(subject.avatarUrl)} alt={account.username} />
                  : <div className="profile-account__avatar" style={{ margin: 0 }}>{initials}</div>}
                {subject && <span className="profile-avatar-cam-btn">{avatarUploading ? '...' : <IconCameraSm />}</span>}
              </div>
              <input ref={avatarInputRef} hidden type="file" accept="image/*" onChange={uploadAvatar} />

              <OverflowMarqueeText text={account.username} className="profile-account__name" />
              <span className={`profile-role-badge ${account.role === 'ADMIN' ? 'profile-role-badge--admin' : ''}`}>
                {account.role === 'ADMIN' ? 'GIẢNG VIÊN / QUẢN TRỊ' : 'SINH VIÊN'}
              </span>

              <div className="profile-account__meta">
                <Row label="Email tài khoản" value={account.email} />
                {subject && <Row label="MSSV" value={subject.studentCode} />}
                {subject && <Row label="Dữ liệu khuôn mặt" value={subject.isTrained ? 'Đã có dữ liệu khuôn mặt' : 'Chưa có dữ liệu khuôn mặt'} />}
              </div>

              <button className="profile-btn profile-btn--outline profile-btn--full" onClick={() => setPwMode(v => !v)}>
                Đổi mật khẩu
              </button>
              {pwMode && (
                <form className="profile-pw-form" onSubmit={submitPassword}>
                  <label className="profile-field"><span>Mật khẩu hiện tại</span><input type="password" required value={pwForm.oldPassword} onChange={e => setPwForm(p => ({...p, oldPassword:e.target.value}))} /></label>
                  <label className="profile-field"><span>Mật khẩu mới</span><input type="password" required value={pwForm.newPassword} onChange={e => setPwForm(p => ({...p, newPassword:e.target.value}))} /></label>
                  <label className="profile-field"><span>Xác nhận mật khẩu</span><input type="password" required value={pwForm.confirmPassword} onChange={e => setPwForm(p => ({...p, confirmPassword:e.target.value}))} /></label>
                  {pwError && <div className="profile-alert profile-alert--error">{pwError}</div>}
                  <button className="profile-btn profile-btn--primary" disabled={pwSaving}>{pwSaving ? 'Đang lưu...' : 'Lưu mật khẩu'}</button>
                </form>
              )}
            </section>

            <section className="profile-card">
              <div className="profile-card__header"><h2>{account.role === 'ADMIN' ? 'Thông tin giảng viên / quản trị' : 'Thông tin sinh viên'}</h2><span className="profile-readonly-badge">Chỉ xem</span></div>
              {subject ? (
                <>
                  <div className="profile-readonly-grid">
                    <Row label="Họ và tên" value={subject.fullName} />
                    <Row label="Tên đăng nhập" value={account.username} />
                    <Row label="MSSV" value={subject.studentCode} />
                    <Row label="Email" value={subject.email || account.email} />
                    <Row label="Số điện thoại" value={subject.phone} />
                    <Row label="Ngày sinh" value={subject.dateOfBirth} />
                    <Row label="Địa chỉ" value={subject.address} />
                  </div>
                  <div className="profile-classes-block">
                    <h3>Lớp đang tham gia</h3>
                    {classes.length ? (
                      <div className="profile-class-list">
                        {classes.map(c => <span key={c.id || c.classId} className="profile-class-chip">{c.code || c.classCode} — {c.name || c.className}</span>)}
                      </div>
                    ) : <p className="profile-muted">Bạn chưa tham gia lớp nào.</p>}
                  </div>
                </>
              ) : account.role === 'ADMIN' ? (
                <div className="profile-readonly-grid">
                  <Row label="Họ và tên" value={account.fullName} />
                  <Row label="Tên đăng nhập" value={account.username} />
                  <Row label="Email" value={account.email} />
                  <Row label="Vai trò" value={isRootAdmin() ? 'Quản trị hệ thống' : 'Giảng viên'} />
                </div>
              ) : <p className="profile-muted">Tài khoản này chưa liên kết hồ sơ sinh viên.</p>}
            </section>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
