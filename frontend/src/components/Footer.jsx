import './Footer.css';

function IconMapPin() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
      <circle cx="12" cy="10" r="3"/>
    </svg>
  );
}

function IconPhone() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.41 2 2 0 0 1 3.6 1.22h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 8.96a16 16 0 0 0 6.29 6.29l.95-.95a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/>
    </svg>
  );
}

function IconMail() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
      <polyline points="22,6 12,13 2,6"/>
    </svg>
  );
}

function IconFacebook() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>
    </svg>
  );
}

function IconGlobe() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/>
      <line x1="2" y1="12" x2="22" y2="12"/>
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
    </svg>
  );
}

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="footer__grid">
          <div className="footer__brand">
            <div className="footer__brand-logo">
              <div className="footer__brand-icon"><img src="/iuh-logo.png" alt="Logo IUH" /></div>
              <div>
                <div className="footer__brand-name">Hệ thống điểm danh IUH</div>
                <div className="footer__brand-sub">Điểm danh bằng nhận diện khuôn mặt</div>
              </div>
            </div>
            <p className="footer__brand-desc">
              Hệ thống hỗ trợ quản lý lớp học, lịch học, buổi điểm danh và ghi nhận
              hiện diện bằng công nghệ nhận diện khuôn mặt.
            </p>
          </div>

          <div>
            <div className="footer__col-title">Liên hệ</div>
            <ul className="footer__contact-list">
              <li className="footer__contact-item">
                <IconMapPin />
                <span>Số 12 Nguyễn Văn Bảo, phường Hạnh Thông, TP. Hồ Chí Minh</span>
              </li>
              <li className="footer__contact-item">
                <IconPhone />
                <a href="tel:02838940390">(028) 3894 0390</a>
              </li>
              <li className="footer__contact-item">
                <IconMail />
                <a href="mailto:dhcn@iuh.edu.vn">dhcn@iuh.edu.vn</a>
              </li>
            </ul>
          </div>

          <div className="footer__social">
            <div className="footer__col-title">Theo dõi chúng tôi</div>
            <div className="footer__social-links">
              <a href="https://www.facebook.com/sviuh/?locale=vi_VN" target="_blank" rel="noreferrer" className="footer__social-link" title="Facebook IUH"><IconFacebook /></a>
              <a href="https://iuh.edu.vn/" target="_blank" rel="noreferrer" className="footer__social-link" title="Website IUH"><IconGlobe /></a>
            </div>
          </div>
        </div>

        <div className="footer__bottom">
          <div className="footer__copyright">
            © {year} <strong>Trường Đại học Công Nghiệp TP HCM</strong>. Bảo lưu mọi quyền.
          </div>
          <div className="footer__bottom-links">
            <a href="#privacy-policy" className="footer__bottom-link">Chính sách bảo mật</a>
            <a href="#terms-of-use" className="footer__bottom-link">Điều khoản sử dụng</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
