import { useEffect, useState } from 'react';
import api from '../api/axios';
import { getAuthFullName, getAuthUsername } from '../utils/authSession';
import './DashboardOverview.css';

const STAT_CONFIG = [
    { key: 'totalSubjects',   label: 'Tổng sinh viên',       sub: 'Đã đăng ký',          color: '#1565c0', bg: '#e3f2fd', icon: 'users'   },
    { key: 'totalClasses',    label: 'Lớp học',              sub: 'Đang hoạt động',       color: '#2e7d32', bg: '#e8f5e9', icon: 'class'   },
    { key: 'trainedSubjects', label: 'Đã train khuôn mặt',   sub: 'Sẵn sàng điểm danh',  color: '#0288d1', bg: '#e1f5fe', icon: 'face'    },
    { key: 'totalUsers',      label: 'Tài khoản hệ thống',   sub: 'Người dùng',           color: '#6a1b9a', bg: '#f3e5f5', icon: 'account' },
];

const STATUS_LABELS = {
    PRESENT: { text: 'Có mặt',  cls: 'present' },
    LATE:    { text: 'Muộn',    cls: 'late'    },
    ABSENT:  { text: 'Vắng',    cls: 'absent'  },
    EXCUSED: { text: 'Có phép', cls: 'excused' },
};

const EMPTY_STATS = {
    totalSubjects: 0,
    totalClasses: 0,
    trainedSubjects: 0,
    totalUsers: 0,
    weekly: [],
    ratio: { total: 0, present: 0, absent: 0, late: 0, excused: 0 },
    recent: [],
};

function StatIcon({ type, color }) {
    const icons = {
        users:   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
        class:   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>,
        face:    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/></svg>,
        account: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
    };
    return <span style={{ color }}>{icons[type]}</span>;
}

const DONUT_R    = 46;
const DONUT_CIRC = 2 * Math.PI * DONUT_R; // ≈ 289.03, khớp với bán kính vòng tròn SVG bên dưới

export default function DashboardOverview() {
    const username = getAuthFullName() || getAuthUsername() || 'Giảng viên';
    const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    const [stats, setStats]     = useState(EMPTY_STATS);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            setLoading(true);
            try {
                // Tổng SV / lớp / tài khoản: dùng lại các API list đã có (chỉ lấy totalElements)
                const [subjectsRes, classesRes, usersRes, overviewRes] = await Promise.all([
                    api.get('/subjects', { params: { page: 0, size: 1 } }),
                    api.get('/classes',  { params: { page: 0, size: 1 } }),
                    api.get('/users',    { params: { page: 0, size: 1 } }),
                    api.get('/dashboard/overview'),
                ]);

                if (cancelled) return;

                setStats({
                    totalSubjects: subjectsRes.data?.totalElements ?? 0,
                    totalClasses:  classesRes.data?.totalElements ?? 0,
                    totalUsers:    usersRes.data?.totalElements ?? 0,
                    trainedSubjects: overviewRes.data?.trainedSubjects ?? 0,
                    weekly: overviewRes.data?.weekly ?? [],
                    ratio:  overviewRes.data?.ratio ?? EMPTY_STATS.ratio,
                    recent: overviewRes.data?.recent ?? [],
                });
            } catch {
                if (!cancelled) {
                    setStats(EMPTY_STATS);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; };
    }, []);

    const weekly = stats.weekly;
    const maxPresent = Math.max(1, ...weekly.map((d) => Math.max(d.present, d.absent)));

    const ratio = stats.ratio;
    const ratioTotal = ratio.present + ratio.absent + ratio.late + ratio.excused;
    const presentPct = ratioTotal ? (ratio.present / ratioTotal) * 100 : 0;
    const absentPct  = ratioTotal ? (ratio.absent / ratioTotal) * 100 : 0;
    const presentDash = (presentPct / 100) * DONUT_CIRC;
    const absentDash  = (absentPct / 100) * DONUT_CIRC;

    return (
        <div className="ov">

            {/* Hero */}
            <div className="ov-hero">
                <div>
                    <h1 className="ov-hero__title">Xin chào, {username}</h1>
                    <p className="ov-hero__sub">Tổng quan hệ thống điểm danh khuôn mặt tự động</p>
                </div>
                <div className="ov-hero__date">{today}</div>
            </div>

            {loading && (
                <p style={{ color: '#8a9bb0', fontSize: 13.5, margin: 0 }}>Đang tải dữ liệu tổng quan...</p>
            )}

            {/* Stat cards */}
            <div className="ov-stats">
                {STAT_CONFIG.map((s) => (
                    <div key={s.key} className="ov-stat-card" style={{ '--c': s.color, '--bg': s.bg }}>
                        <div className="ov-stat-card__icon">
                            <StatIcon type={s.icon} color={s.color} />
                        </div>
                        <div className="ov-stat-card__body">
                            <div className="ov-stat-card__value">{stats[s.key]}</div>
                            <div className="ov-stat-card__label">{s.label}</div>
                            <div className="ov-stat-card__sub">{s.sub}</div>
                        </div>
                        <div className="ov-stat-card__bar" />
                    </div>
                ))}
            </div>

            <div className="ov-row">
                {/* Bar chart điểm danh tuần */}
                <div className="ov-card ov-chart">
                    <div className="ov-card__header">
                        <h3 className="ov-card__title">Điểm danh tuần này</h3>
                        <div className="ov-chart-legend">
                            <span className="ov-chart-legend__dot" style={{ background: '#1565c0' }} /> Có mặt
                            <span className="ov-chart-legend__dot" style={{ background: '#ef5350', marginLeft: 12 }} /> Vắng
                        </div>
                    </div>

                    {weekly.length === 0 ? (
                        <p style={{ color: '#b0bec5', fontSize: 13, textAlign: 'center', padding: '32px 0' }}>
                            Chưa có dữ liệu điểm danh trong tuần này
                        </p>
                    ) : (
                        <div className="ov-bar-chart">
                            {weekly.map((d) => (
                                <div key={d.day} className="ov-bar-group">
                                    <div className="ov-bar-wrap">
                                        <div className="ov-bar ov-bar--present"
                                            style={{ height: `${(d.present / maxPresent) * 100}%` }}>
                                            {d.present > 0 && <span className="ov-bar-tip">{d.present}</span>}
                                        </div>
                                        <div className="ov-bar ov-bar--absent"
                                            style={{ height: `${(d.absent / maxPresent) * 100}%` }}>
                                            {d.absent > 0 && <span className="ov-bar-tip">{d.absent}</span>}
                                        </div>
                                    </div>
                                    <div className="ov-bar-label">{d.day}</div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Donut chart tỷ lệ */}
                <div className="ov-card ov-donut-card">
                    <div className="ov-card__header">
                        <h3 className="ov-card__title">Tỷ lệ điểm danh</h3>
                    </div>
                    <div className="ov-donut-wrap">
                        <svg viewBox="0 0 120 120" className="ov-donut-svg">
                            <circle cx="60" cy="60" r={DONUT_R} fill="none" stroke="#f0f4f8" strokeWidth="16" />
                            <circle cx="60" cy="60" r={DONUT_R} fill="none" stroke="#1565c0" strokeWidth="16"
                                strokeDasharray={`${presentDash} ${DONUT_CIRC - presentDash}`}
                                strokeLinecap="round"
                                transform="rotate(-90 60 60)"
                            />
                            <circle cx="60" cy="60" r={DONUT_R} fill="none" stroke="#ef5350" strokeWidth="16"
                                strokeDasharray={`${absentDash} ${DONUT_CIRC - absentDash}`}
                                strokeDashoffset={-presentDash}
                                strokeLinecap="round"
                                transform="rotate(-90 60 60)"
                            />
                        </svg>
                        <div className="ov-donut-center">
                            <span className="ov-donut-pct">{presentPct.toFixed(0)}%</span>
                            <span className="ov-donut-sub">Có mặt</span>
                        </div>
                    </div>
                    <div className="ov-donut-legend">
                        <div className="ov-donut-legend__item">
                            <span style={{ background: '#1565c0' }} />
                            <div><div>Có mặt</div><strong>{ratio.present} lượt</strong></div>
                        </div>
                        <div className="ov-donut-legend__item">
                            <span style={{ background: '#ef5350' }} />
                            <div><div>Vắng mặt</div><strong>{ratio.absent} lượt</strong></div>
                        </div>
                        <div className="ov-donut-legend__item">
                            <span style={{ background: '#ff9800' }} />
                            <div><div>Có phép</div><strong>{ratio.excused} lượt</strong></div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Recent attendance */}
            <div className="ov-card">
                <div className="ov-card__header">
                    <h3 className="ov-card__title">Điểm danh gần đây</h3>
                    <span className="ov-card__badge">Mới nhất</span>
                </div>
                <table className="ov-table">
                    <thead>
                        <tr>
                            <th>Sinh viên</th>
                            <th>Lớp</th>
                            <th>Thời gian</th>
                            <th>Trạng thái</th>
                        </tr>
                    </thead>
                    <tbody>
                        {stats.recent.length === 0 && (
                            <tr>
                                <td colSpan={4} style={{ textAlign: 'center', color: '#b0bec5', padding: 24 }}>
                                    {loading ? 'Đang tải...' : 'Chưa có bản ghi điểm danh nào'}
                                </td>
                            </tr>
                        )}
                        {stats.recent.map((r, i) => {
                            const st = STATUS_LABELS[r.status] || { text: r.status || '—', cls: 'present' };
                            return (
                                <tr key={i}>
                                    <td><strong>{r.subjectFullName || '—'}</strong></td>
                                    <td>{r.classRoomName || '—'}</td>
                                    <td style={{ color: '#8a9bb0' }}>
                                        {r.checkedAt
                                            ? new Date(r.checkedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                                            : '—'}
                                    </td>
                                    <td>
                                        <span className={`ov-status ov-status--${st.cls}`}>{st.text}</span>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

        </div>
    );
}