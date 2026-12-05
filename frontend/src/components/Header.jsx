import { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import './Header.css';
import NotificationPanel from './NotificationPanel';
import api from '../api/axios';
import { clearAuthStorage, getAuthRole, getAuthUsername, isRootAdmin } from '../utils/authSession';
import { getApiOrigin } from '../utils/serverConfig';

function IconHome() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
      <polyline points="9 22 9 12 15 12 15 22"/>
    </svg>
  );
}

function IconScan() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/>
      <path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>
      <circle cx="12" cy="12" r="3"/><path d="M12 5v2"/><path d="M12 17v2"/>
      <path d="M5 12h2"/><path d="M17 12h2"/>
    </svg>
  );
}

function IconDashboard() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/>
      <rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>
    </svg>
  );
}

function IconSchool() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m22 10-10-5L2 10l10 5 10-5Z"/><path d="M6 12v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>
    </svg>
  );
}

function IconHistory() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
    </svg>
  );
}

function IconBell() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </svg>
  );
}

function IconLogout() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
      <polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
    </svg>
  );
}

function IconUser() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
      <circle cx="12" cy="7" r="4"/>
    </svg>
  );
}

function IconChevron() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width:13, height:13 }}>
      <polyline points="6 9 12 15 18 9"/>
    </svg>
  );
}

// ---------- avatar helpers ----------
const avatarSrc = (url) => (url ? (url.startsWith('http') ? url : `${getApiOrigin()}${url}`) : null);

export default function Header({ onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const menuRef = useRef(null);

  const username = getAuthUsername() || 'User';
  const role = getAuthRole() || 'USER';
  const roleDisplay = role === 'ADMIN' ? (isRootAdmin() ? 'Quản trị hệ thống' : 'Giảng viên') : 'Sinh viên';
  const initials = username.slice(0, 2).toUpperCase();

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/';
    if (path === '/admin/dashboard') return location.pathname.startsWith('/admin');
    return location.pathname === path;
  };

 const isNotificationsPage = location.pathname === '/user/notifications';

  // Lấy avatar của user đang đăng nhập (chỉ áp dụng với tài khoản sinh viên có hồ sơ Subject)
  useEffect(() => {
    if (role === 'ADMIN') {
      setAvatarUrl(null);
      return;
    }
    let cancelled = false;
    api.get('/subjects/me/avatar')
      .then(res => { if (!cancelled) setAvatarUrl(res.data?.avatarUrl || null); })
      .catch(() => { if (!cancelled) setAvatarUrl(null); });
    return () => { cancelled = true; };
  }, [role]);

  useEffect(() => {
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (e.target.closest('.header__icon-btn')) return;
      if (e.target.closest('.notification-panel')) return;
      if (notificationOpen) {
        setNotificationOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [notificationOpen]);

  const handleLogout = () => {
    clearAuthStorage();
    setMenuOpen(false);
    if (onLogout) onLogout();
    navigate('/login');
  };

const navLinks = [
    { to: '/home', label: 'Trang chủ', icon: <IconHome /> },
    ...(role !== 'ADMIN' ? [{ to: '/scan', label: 'Điểm danh', icon: <IconScan /> }] : []),
    ...(role !== 'ADMIN' ? [{ to: '/my-classes', label: 'Lớp của tôi', icon: <IconSchool /> }] : []),
    ...(role !== 'ADMIN' ? [{ to: '/attendance-history', label: 'Lịch sử', icon: <IconHistory /> }] : []),
    ...(role === 'ADMIN' ? [{ to: '/admin/dashboard', label: 'Quản trị', icon: <IconDashboard /> }] : []),
    ...(role === 'ADMIN' ? [{ to: '/scan', label: 'Quét mặt', icon: <IconScan /> }] : []),
]; 

  const toggleNotification = () => {
    setNotificationOpen(prev => !prev);
    if (menuOpen) setMenuOpen(false);
  };

  return (
    <>
      <header className="header">
        <Link to="/home" className="header__logo">
          <div className="header__logo-icon">
            <img src="/iuh-logo.png" alt="Logo Trường Đại học Công Nghiệp TP HCM" />
          </div>
          <div className="header__logo-text">
            <span className="header__logo-name">Hệ thống điểm danh IUH</span>
            <span className="header__logo-sub">Điểm danh bằng nhận diện khuôn mặt</span>
          </div>
        </Link>

        <div className="header__divider" />

        <nav className="header__nav">
          {navLinks.map(link => (
            <Link
              key={link.to}
              to={link.to}
              className={`header__nav-link ${isActive(link.to) ? 'active' : ''}`}
            >
              {link.icon}
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="header__actions">
         <button
  className={`header__icon-btn ${isNotificationsPage ? 'active' : ''}`}
  title="Thông báo"
  onClick={toggleNotification}
>
  <IconBell />
  <span className="header__badge" />
</button>

          <div className="header__user" ref={menuRef} onClick={() => setMenuOpen(v => !v)}>
            <div className="header__avatar">
              {avatarSrc(avatarUrl)
                ? <img src={avatarSrc(avatarUrl)} alt={username} className="header__avatar-img" />
                : initials}
            </div>
            <div className="header__user-info">
              <div className="header__user-name">{username}</div>
              <div className="header__user-role">{roleDisplay}</div>
            </div>
            <IconChevron />

            {menuOpen && (
              <div className="header__user-menu" onClick={e => e.stopPropagation()}>
                <button className="header__user-menu-item" onClick={() => { navigate('/profile'); setMenuOpen(false); }}>
                  <IconUser /> Hồ sơ cá nhân
                </button>
                <div className="header__user-menu-sep" />
                <button className="header__user-menu-item danger" onClick={handleLogout}>
                  <IconLogout /> Đăng xuất
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <NotificationPanel
        isOpen={notificationOpen}
        onClose={() => setNotificationOpen(false)}
      />

      <nav className="mobile-bottom-nav" aria-label="Điều hướng di động">
        {navLinks.map(link => (
          <Link
            key={link.to}
            to={link.to}
            className={`mobile-bottom-nav__item ${isActive(link.to) ? 'active' : ''}`}
          >
            <span className="mobile-bottom-nav__icon">{link.icon}</span>
            <span className="mobile-bottom-nav__label">{link.label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
