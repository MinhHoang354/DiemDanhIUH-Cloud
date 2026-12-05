import { Link } from 'react-router-dom';
import './Home.css';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { getAuthRole, getAuthToken } from '../utils/authSession';

const Icon = ({ type }) => {
  const paths = {
    face: <><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="11" r="4"/><path d="M7 19c1.2-2.2 2.8-3 5-3s3.8.8 5 3"/></>,
    class: <><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h2m2 0h2m-6 4h2m2 0h2M10 21v-3h4v3"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3m2 0h3m-8 3h3"/></>,
    session: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2M8 3 6 2m2-2 2 2"/></>,
    chart: <><path d="M4 20V10m5 10V4m6 16v-7m5 7H2"/></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M10 21h4"/></>,
    account: <><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0m1-10v6m-3-3h6"/></>,
    camera: <><path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10H2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/></>,
    open: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18m-9 3v5m-2-3 2-2 2 2"/></>,
    check: <><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[type]}</svg>;
};

const FEATURES = [
  ['face', 'Nhận diện khuôn mặt', 'Sử dụng mô hình ArcFace 512-dim kết hợp YuNet để xác thực khuôn mặt nhanh và chính xác.'],
  ['class', 'Quản lý lớp học', 'Quản lý lớp, sinh viên và tài khoản được liên kết trên cùng một hệ thống.'],
  ['calendar', 'Lịch điểm danh', 'Tạo lịch định kỳ theo lớp học, ngày trong tuần, thời gian và địa điểm.'],
  ['session', 'Buổi điểm danh', 'Tạo, mở và đóng từng buổi điểm danh để sinh viên ghi nhận hiện diện đúng lớp.'],
  ['chart', 'Lịch sử và thống kê', 'Theo dõi trạng thái có mặt, vắng mặt, đi muộn và có phép theo từng buổi.'],
  ['bell', 'Thông báo', 'Hỗ trợ quản trị viên gửi thông báo và sinh viên theo dõi nội dung được nhận.'],
];

const STEPS = [
  ['01', 'account', 'Tạo hoặc liên kết tài khoản', 'Sinh viên tạo tài khoản mới hoặc liên kết với hồ sơ đã có trong hệ thống.'],
  ['02', 'camera', 'Đăng ký khuôn mặt', 'Sinh viên thu thập ảnh khuôn mặt một lần để dùng cho các buổi điểm danh.'],
  ['03', 'open', 'Mở buổi điểm danh', 'Giảng viên tạo lớp, mở buổi điểm danh theo lịch học.'],
  ['04', 'check', 'Quét mặt và ghi nhận', 'Sinh viên quét khuôn mặt; kết quả được lưu ngay vào danh sách điểm danh.'],
];

function FaceScanVisual() {
  return <div className="hm-scan-wrap">
    <div className="hm-ring hm-ring--1"/><div className="hm-ring hm-ring--2"/><div className="hm-ring hm-ring--3"/>
    <div className="hm-face-frame">
      <svg className="hm-face-svg" viewBox="0 0 200 220" fill="none">
        <path d="M20 60V20h40M140 20h40v40M20 160v40h40M140 200h40v-40" stroke="#274394" strokeWidth="3" strokeLinecap="round"/>
        <ellipse cx="100" cy="105" rx="55" ry="68" stroke="rgba(39,67,148,.35)" strokeWidth="1.5"/>
        <ellipse cx="78" cy="92" rx="10" ry="7" stroke="#274394"/><ellipse cx="122" cy="92" rx="10" ry="7" stroke="#274394"/>
        <circle cx="78" cy="92" r="3.5" fill="#274394"/><circle cx="122" cy="92" r="3.5" fill="#274394"/>
        <path d="m100 98-7 18q7 3 14 0M84 130q16 12 32 0" stroke="#274394" strokeWidth="1.5" strokeLinecap="round"/>
        <line x1="25" y1="110" x2="175" y2="110" stroke="#D62828" strokeWidth="1.5"><animateTransform attributeName="transform" type="translate" values="0,-60;0,60;0,-60" dur="2.8s" repeatCount="indefinite"/></line>
        <circle cx="155" cy="38" r="12" fill="#274394"/><path d="m149 38 5 5 8-10" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <div className="hm-chip hm-chip--tl">Đã phát hiện khuôn mặt</div>
      <div className="hm-chip hm-chip--br">Đang quét...</div>
      <div className="hm-chip hm-chip--bl">Sẵn sàng điểm danh</div>
    </div>
  </div>;
}

export default function Home() {
  const token = getAuthToken();
  const role = getAuthRole();
  const entryPath = token ? (role === 'ADMIN' ? '/admin/dashboard' : '/scan') : '/login';
  const entryLabel = token ? (role === 'ADMIN' ? 'Vào trang quản trị' : 'Điểm danh ngay') : 'Vào hệ thống';

  return <div className="hm">
    <Header/>
    <main>
      <section className="hm-hero">
        <div className="hm-hero__bg-grid"/><div className="hm-hero__blob hm-hero__blob--1"/><div className="hm-hero__blob hm-hero__blob--2"/>
        <div className="hm-hero__content">
          <div className="hm-hero__badge">Hệ thống điểm danh IUH</div>
          <h1 className="hm-hero__title">Điểm danh khuôn mặt<br/><span className="hm-hero__title-accent">nhanh chóng, quản lý tập trung</span></h1>
          <p className="hm-hero__desc">Hệ thống hỗ trợ sinh viên điểm danh bằng khuôn mặt, đồng thời giúp giảng viên và quản trị viên quản lý lớp học, lịch học, buổi điểm danh và theo dõi kết quả trên một nền tảng thống nhất.</p>
          <div className="hm-hero__actions"><Link to={entryPath} className="hm-btn hm-btn--primary">{entryLabel} <span aria-hidden="true">→</span></Link><a href="#how" className="hm-btn hm-btn--ghost">Xem quy trình</a></div>
          <div className="hm-hero__trust"><span>Quản lý theo lớp</span><span>Cập nhật thời gian thực</span><span>Theo dõi lịch sử</span></div>
        </div>
        <div className="hm-hero__visual"><FaceScanVisual/></div>
      </section>

      <section className="hm-section" id="features">
        <div className="hm-section__header"><div className="hm-section__eyebrow">Tính năng hệ thống</div><h2 className="hm-section__title">Quản lý điểm danh trên một nền tảng</h2><p className="hm-section__sub">Các chức năng chính được xây dựng cho sinh viên và quản trị viên trong quy trình điểm danh.</p></div>
        <div className="hm-features">{FEATURES.map(([icon, title, desc]) => <article key={title} className="hm-feat-card"><div className="hm-feat-card__icon"><Icon type={icon}/></div><h3 className="hm-feat-card__title">{title}</h3><p className="hm-feat-card__desc">{desc}</p><div className="hm-feat-card__accent"/></article>)}</div>
      </section>

      <section className="hm-section hm-section--alt" id="how">
        <div className="hm-section__header"><div className="hm-section__eyebrow">Quy trình sử dụng</div><h2 className="hm-section__title">Từ tài khoản đến kết quả điểm danh</h2></div>
        <div className="hm-steps">{STEPS.map(([num, icon, title, desc], i) => <article key={num} className="hm-step"><div className="hm-step__num">{num}</div><div className="hm-step__icon"><Icon type={icon}/></div><h3 className="hm-step__title">{title}</h3><p className="hm-step__desc">{desc}</p>{i < STEPS.length - 1 && <div className="hm-step__arrow">→</div>}</article>)}</div>
      </section>

      <section className="hm-cta"><div className="hm-cta__inner"><div className="hm-cta__icon"><Icon type="face"/></div><h2 className="hm-cta__title">Sẵn sàng bắt đầu điểm danh?</h2><p className="hm-cta__desc">Đăng nhập để tham gia lớp học, đăng ký khuôn mặt và điểm danh theo buổi học.</p><Link to={entryPath} className="hm-btn hm-btn--white">{entryLabel} <span aria-hidden="true">→</span></Link></div></section>
    </main>
    <Footer/>
  </div>;
}
