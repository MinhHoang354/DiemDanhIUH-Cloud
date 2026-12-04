import { useState, useEffect, useCallback, useMemo } from 'react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import api from '../api/axios';
import { useToast } from '../components/Toast';
import './MyAttendanceHistoryPage.css';

/* ---------- icons ---------- */
function IconHistory() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
    </svg>
  );
}
function IconFilter() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
    </svg>
  );
}
function IconRefresh() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="1 4 1 10 7 10"/><polyline points="23 20 23 14 17 14"/>
      <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4-4.64 4.36A9 9 0 0 1 3.51 15"/>
    </svg>
  );
}
function IconDownload() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
      <polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
    </svg>
  );
}
function IconChevronLeft() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6"/>
    </svg>
  );
}
function IconChevronRight() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6"/>
    </svg>
  );
}
function IconInbox() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/>
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>
    </svg>
  );
}
function IconLocation() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>
    </svg>
  );
}
function IconUser() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
    </svg>
  );
}
function IconClass() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 10 12 5 2 10l10 5 10-5Z"/>
      <path d="M6 12v5c0 1.1 2.7 3 6 3s6-1.9 6-3v-5"/>
    </svg>
  );
}


const STATUS_MAP = {
  PRESENT: { label: 'Có mặt', cls: 'present' },
  ABSENT: { label: 'Vắng mặt', cls: 'absent' },
  EXCUSED: { label: 'Có phép', cls: 'excused' },
};

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'PRESENT', label: 'Có mặt' },
  { value: 'ABSENT', label: 'Vắng mặt' },
  { value: 'EXCUSED', label: 'Có phép' },
];

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => CURRENT_YEAR - i);
const PAGE_SIZE = 10;

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

// Lấy tên lớp từ nhiều khả năng tên field khác nhau tuỳ vào response BE trả về
function extractClassName(subject) {
  if (!subject) return null;
  const activeClassNames = (subject.activeClasses || [])
    .map((item) => item.classCode || item.code || item.className || item.name)
    .filter(Boolean);
  if (activeClassNames.length > 0) return activeClassNames.join(', ');
  return (
    subject.classRoomName ||
    subject.className ||
    subject.classRoom?.name ||
    subject.classRoom?.className ||
    subject.clazz?.name ||
    subject.class?.name ||
    null
  );
}

export default function MyAttendanceHistoryPage({ onLogout }) {
  const toast = useToast();

  const [subjectId, setSubjectId] = useState(null);
  const [subjectInfo, setSubjectInfo] = useState(null);
  const [subjectLoading, setSubjectLoading] = useState(true);
  const [subjectError, setSubjectError] = useState(false);

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);

  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [status, setStatus] = useState(''); // lọc trạng thái - xử lý ở FE
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/subjects/me');
        setSubjectId(res.data?.id ?? null);
        setSubjectInfo(res.data ?? null);
        if (!res.data?.id) setSubjectError(true);
      } catch {
        setSubjectError(true);
      } finally {
        setSubjectLoading(false);
      }
    })();
  }, []);

  const fetchHistory = useCallback(async (opts = {}) => {
    if (!subjectId) return;
    const targetPage = opts.page ?? page;
    const targetMonth = opts.month !== undefined ? opts.month : month;
    const targetYear = opts.year !== undefined ? opts.year : year;

    setLoading(true);
    try {
      const res = await api.get('/attendance/history', {
        params: {
          subjectId,
          month: targetMonth || undefined,
          year: targetYear || undefined,
          page: targetPage,
          size: PAGE_SIZE,
        },
      });
      const data = res.data ?? {};
      const content = data.content ?? [];
      setRecords(content);
      setTotalPages(data.totalPages ?? (content.length ? 1 : 0));
      setTotalElements(data.totalElements ?? content.length);
      setPage(data.number ?? targetPage);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Không tải được lịch sử điểm danh!');
      setRecords([]);
      setTotalPages(0);
      setTotalElements(0);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId]);

  useEffect(() => {
    if (subjectId) fetchHistory({ page: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId]);

  const handleFilter = () => fetchHistory({ page: 0, month, year });

  const handleResetFilter = () => {
    setMonth('');
    setYear('');
    setStatus('');
    fetchHistory({ page: 0, month: '', year: '' });
  };

  const handlePrev = () => {
    if (page > 0) fetchHistory({ page: page - 1 });
  };
  const handleNext = () => {
    if (page < totalPages - 1) fetchHistory({ page: page + 1 });
  };

  const handleExport = async () => {
    if (!subjectId) return;
    setExporting(true);
    try {
      const res = await api.get('/attendance/history/export', {
        params: { subjectId, month: month || undefined, year: year || undefined },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      const suffix = `${month ? '_T' + month : ''}${year ? '_' + year : ''}`;
      link.setAttribute('download', `lichsu_diemdanh_${subjectId}${suffix}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Xuất Excel thất bại!');
    } finally {
      setExporting(false);
    }
  };

  const className = useMemo(() => extractClassName(subjectInfo), [subjectInfo]);

  // Lọc theo trạng thái được xử lý hoàn toàn ở FE trên tập dữ liệu của trang hiện tại
  const filteredRecords = useMemo(() => {
    if (!status) return records;
    return records.filter((r) => r.attendanceStatus === status);
  }, [records, status]);

  return (
    <div className="ah-shell">
      <Header onLogout={onLogout} />

      <main className="ah-page" style={{ marginTop: 'var(--header-h)' }}>
      <div className="ah-heading">
        <h1><IconHistory /> Lịch sử điểm danh</h1>
        <p>Tra cứu lại toàn bộ các buổi điểm danh của bạn.</p>

        {!subjectLoading && !subjectError && subjectInfo && (
          <div className="ah-subject-info">
            {subjectInfo.fullName && (
              <span className="ah-subject-chip">
                <IconUser /> {subjectInfo.fullName}
                {subjectInfo.studentCode ? ` (${subjectInfo.studentCode})` : ''}
              </span>
            )}
            {className && (
              <span className="ah-subject-chip ah-subject-chip--class">
                <IconClass /> Lớp {className}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="ah-toolbar">
        <div className="ah-filters">
          <div className="ah-filter-field">
            <label>Tháng</label>
            <select value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="">Tất cả</option>
              {MONTHS.map((m) => (
                <option key={m} value={m}>Tháng {m}</option>
              ))}
            </select>
          </div>
          <div className="ah-filter-field">
            <label>Năm</label>
            <select value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">Tất cả</option>
              {YEARS.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div className="ah-filter-field">
            <label>Trạng thái</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <button className="ah-btn ah-btn--primary" onClick={handleFilter} disabled={loading}>
            <IconFilter /> Lọc
          </button>
          <button className="ah-btn ah-btn--ghost" onClick={handleResetFilter} disabled={loading}>
            <IconRefresh /> Đặt lại
          </button>
        </div>

        <button className="ah-btn ah-btn--outline" onClick={handleExport} disabled={exporting || !subjectId}>
          <IconDownload /> {exporting ? 'Đang xuất...' : 'Xuất Excel'}
        </button>
      </div>

      <div className="ah-card">
        {subjectLoading && <p className="ah-hint">Đang tải thông tin sinh viên...</p>}

        {!subjectLoading && subjectError && (
          <p className="ah-hint">
            Tài khoản của bạn chưa được liên kết với hồ sơ sinh viên nào nên không thể tra cứu lịch sử điểm danh.
          </p>
        )}

        {!subjectLoading && !subjectError && (
          <>
            {loading ? (
              <div className="ah-loading">
                <div className="ah-spinner" />
                <span>Đang tải lịch sử điểm danh...</span>
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="ah-empty">
                <IconInbox />
                <p>Không tìm thấy bản ghi điểm danh nào</p>
                <span>Thử đổi bộ lọc tháng/năm/trạng thái hoặc đặt lại bộ lọc.</span>
              </div>
            ) : (
              <div className="ah-table-wrap">
                <table className="ah-table">
                  <thead>
                    <tr>
                      <th>Buổi điểm danh</th>
                      <th>Lớp</th>
                      <th>Địa điểm</th>
                      <th>Bắt đầu</th>
                      <th>Thời gian điểm danh</th>
                      <th>Trạng thái</th>
                      <th>Phương thức</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((r) => {
                      const st = STATUS_MAP[r.attendanceStatus] || { label: r.attendanceStatus || '—', cls: 'absent' };
                      return (
                        <tr key={r.id}>
                          <td className="ah-cell-main">{r.sessionName || '—'}</td>
                          <td>{r.classRoomName || '—'}</td>
                          <td>
                            <span className="ah-location">
                              <IconLocation /> {r.sessionLocation || '—'}
                            </span>
                          </td>
                          <td>{formatDateTime(r.sessionStartTime)}</td>
                          <td>{formatDateTime(r.checkedAt)}</td>
                          <td>
                            <span className={`ah-badge ah-badge--${st.cls}`}>{st.label}</span>
                          </td>
                          <td>{r.method || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {records.length > 0 && (
              <div className="ah-pagination">
                <span className="ah-pagination-info">
                  Trang {page + 1} / {Math.max(totalPages, 1)} · {totalElements} bản ghi
                  {status ? ` · đang hiển thị ${filteredRecords.length} bản ghi khớp trạng thái trên trang này` : ''}
                </span>
                <div className="ah-pagination-actions">
                  <button className="ah-page-btn" onClick={handlePrev} disabled={page <= 0 || loading}>
                    <IconChevronLeft />
                  </button>
                  <button className="ah-page-btn" onClick={handleNext} disabled={page >= totalPages - 1 || loading}>
                    <IconChevronRight />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      </main>

      <Footer />
    </div>
  );
}