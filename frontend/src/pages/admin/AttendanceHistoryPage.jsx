import { useState, useEffect, useRef } from 'react';
import api from '../../api/axios';
import { useToast } from '../../components/Toast';
import './AttendanceHistoryPage.css';

const PAGE_SIZE = 6;

const STATUS_MAP = {
    PRESENT: { label: 'Có mặt',   cls: 'present' },
    ABSENT:  { label: 'Vắng mặt', cls: 'absent'  },
    LATE:    { label: 'Đi muộn',  cls: 'late'    },
    EXCUSED: { label: 'Có phép',  cls: 'excused' },
};

const STAT_ITEMS = [
    { key: 'present', label: 'Có mặt',   color: '#2e7d32' },
    { key: 'late',    label: 'Đi trễ',   color: '#e65100' },
    { key: 'excused', label: 'Có phép',  color: '#1565c0' },
    { key: 'absent',  label: 'Vắng mặt', color: '#c62828' },
];

const currentYear = new Date().getFullYear();
const MONTHS = [
    { value: '', label: 'Tất cả tháng' },
    ...Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `Tháng ${i + 1}` })),
];
const YEARS = Array.from({ length: 5 }, (_, i) => currentYear - i);

const EMPTY_STATS = { total: 0, present: 0, absent: 0, late: 0, excused: 0, avgConfidence: null };

function getSubjectClassLabel(subject) {
    const labels = (subject?.activeClasses || [])
        .map(item => item.classCode || item.code || item.className || item.name)
        .filter(Boolean);
    return labels.join(', ');
}

function SubjectDropdown({ subjects, selectedId, onSelect }) {
    const [open,  setOpen]  = useState(false);
    const [query, setQuery] = useState('');
    const ref = useRef(null);

    useEffect(() => {
        const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', h);
        return () => document.removeEventListener('mousedown', h);
    }, []);

    const normalizedQuery = query.toLowerCase();
    const filtered = subjects.filter(s =>
        s.fullName?.toLowerCase().includes(normalizedQuery) ||
        s.studentCode?.toLowerCase().includes(normalizedQuery) ||
        getSubjectClassLabel(s).toLowerCase().includes(normalizedQuery)
    );

    const selected = subjects.find(s => String(s.id) === String(selectedId));

    return (
        <div ref={ref} style={{ position: 'relative', flex: 1, maxWidth: 400 }}>
            <div className="ah-dd-trigger" onClick={() => setOpen(v => !v)}>
                <span style={{ color: selected ? '#0d1b2a' : '#8a9bb0', fontSize: 14 }}>
                    {selected
                        ? `${selected.fullName} · ${selected.studentCode || `#${selected.id}`}`
                        : '— Chọn sinh viên —'}
                </span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                    style={{ width: 14, height: 14, color: '#8a9bb0', transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }}>
                    <polyline points="6 9 12 15 18 9"/>
                </svg>
            </div>

            {open && (
                <div className="ah-dd-panel">
                    <div style={{ padding: '10px 12px', borderBottom: '1px solid #f0f4f8' }}>
                        <div style={{ position: 'relative' }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                                style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', width: 14, height: 14, color: '#b0bec5' }}>
                                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                            </svg>
                            <input autoFocus
                                placeholder="Tìm theo tên, mã SV, lớp..."
                                value={query} onChange={e => setQuery(e.target.value)}
                                onClick={e => e.stopPropagation()}
                                style={{ width: '100%', padding: '8px 10px 8px 30px', border: '1.5px solid #dde3ed', borderRadius: 7, fontSize: 13, outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' }}
                            />
                        </div>
                    </div>
                    <div style={{ maxHeight: 260, overflowY: 'auto' }}>
                        {filtered.length === 0 ? (
                            <div style={{ padding: 18, textAlign: 'center', color: '#8a9bb0', fontSize: 13 }}>Không tìm thấy</div>
                        ) : filtered.map(s => {
                            const classLabel = getSubjectClassLabel(s);
                            return (
                                <div key={s.id}
                                    className={`ah-dd-option ${String(s.id) === String(selectedId) ? 'selected' : ''}`}
                                    onClick={() => { onSelect(String(s.id)); setOpen(false); setQuery(''); }}>
                                    <div>
                                        <div style={{ fontWeight: 600, fontSize: 14, color: '#0d1b2a' }}>{s.fullName}</div>
                                        <div style={{ fontSize: 12, color: '#8a9bb0', marginTop: 2 }}>
                                            {s.studentCode || `#${s.id}`}{classLabel ? ` · ${classLabel}` : ''}
                                        </div>
                                    </div>
                                    {String(s.id) === String(selectedId) && (
                                        <svg viewBox="0 0 24 24" fill="none" stroke="#1976d2" strokeWidth="2.5"
                                            style={{ width: 15, height: 15, flexShrink: 0 }}>
                                            <polyline points="20 6 9 17 4 12"/>
                                        </svg>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

function Pager({ current, total, onChange }) {
    if (total <= 1) return null;
    return (
        <div className="ah-pager">
            <button className="ah-pager__btn" disabled={current === 0} onClick={() => onChange(current - 1)}>‹</button>
            {Array.from({ length: total }, (_, i) => (
                <button key={i} className={`ah-pager__btn ${i === current ? 'active' : ''}`} onClick={() => onChange(i)}>
                    {i + 1}
                </button>
            ))}
            <button className="ah-pager__btn" disabled={current === total - 1} onClick={() => onChange(current + 1)}>›</button>
        </div>
    );
}

function IconDownload() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 15, height: 15 }}>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
    );
}

function IconEye() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14 }}>
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
            <circle cx="12" cy="12" r="3"/>
        </svg>
    );
}

function ExcuseModal({ target, reason, onReasonChange, submitting, onCancel, onConfirm }) {
    if (!target) return null;
    return (
        <div style={{
            position: 'fixed', inset: 0, background: 'rgba(13,27,42,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
            <div style={{ background: '#fff', borderRadius: 12, padding: 24, width: 380, boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 16, color: '#0d1b2a' }}>Gán có phép</h3>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: '#4a5568' }}>
                    {target.subjectFullName || 'Sinh viên'} · {target.sessionName || 'Buổi điểm danh'}
                </p>
                <textarea
                    autoFocus
                    placeholder="Lý do nghỉ phép (không bắt buộc)..."
                    value={reason}
                    onChange={e => onReasonChange(e.target.value)}
                    rows={3}
                    style={{ width: '100%', boxSizing: 'border-box', padding: 10, border: '1.5px solid #dde3ed', borderRadius: 8, fontSize: 13, fontFamily: 'inherit', resize: 'vertical' }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
                    <button onClick={onCancel}
                        style={{ padding: '8px 14px', borderRadius: 7, border: '1px solid #dde3ed', background: '#fff', cursor: 'pointer', fontSize: 13 }}>
                        Huỷ
                    </button>
                    <button onClick={onConfirm} disabled={submitting}
                        style={{ padding: '8px 14px', borderRadius: 7, border: 'none', background: '#1565c0', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                        {submitting ? 'Đang lưu...' : 'Xác nhận'}
                    </button>
                </div>
            </div>
        </div>
    );
}

function ViewReasonModal({ target, onClose }) {
    if (!target) return null;
    return (
        <div style={{
            position: 'fixed', inset: 0, background: 'rgba(13,27,42,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
            <div style={{ background: '#fff', borderRadius: 12, padding: 24, width: 380, boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 16, color: '#0d1b2a' }}>Lý do có phép</h3>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: '#4a5568' }}>
                    {target.subjectFullName || 'Sinh viên'} · {target.sessionName || 'Buổi điểm danh'}
                </p>
                <div style={{
                    background: '#f7f9fc', border: '1px solid #e3e8ef', borderRadius: 8,
                    padding: 12, fontSize: 13, color: '#0d1b2a', minHeight: 60, whiteSpace: 'pre-wrap'
                }}>
                    {target.note?.trim() ? target.note : <span style={{ color: '#b0bec5' }}>Không có lý do</span>}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
                    <button onClick={onClose}
                        style={{ padding: '8px 14px', borderRadius: 7, border: '1px solid #dde3ed', background: '#fff', cursor: 'pointer', fontSize: 13 }}>
                        Đóng
                    </button>
                </div>
            </div>
        </div>
    );
}

function CancelExcuseModal({ target, submitting, onCancel, onConfirm }) {
    if (!target) return null;
    return (
        <div style={{
            position: 'fixed', inset: 0, background: 'rgba(13,27,42,0.4)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000
        }}>
            <div style={{ background: '#fff', borderRadius: 12, padding: 24, width: 380, boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 16, color: '#0d1b2a' }}>Bỏ gán có phép?</h3>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: '#4a5568' }}>
                    {target.subjectFullName || 'Sinh viên'} · {target.sessionName || 'Buổi điểm danh'} sẽ chuyển về <b>Vắng mặt</b> và xóa lý do đã gán.
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button onClick={onCancel}
                        style={{ padding: '8px 14px', borderRadius: 7, border: '1px solid #dde3ed', background: '#fff', cursor: 'pointer', fontSize: 13 }}>
                        Huỷ
                    </button>
                    <button onClick={onConfirm} disabled={submitting}
                        style={{ padding: '8px 14px', borderRadius: 7, border: 'none', background: '#c62828', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
                        {submitting ? 'Đang xử lý...' : 'Bỏ gán'}
                    </button>
                </div>
            </div>
        </div>
    );
}

const MODE_STUDENT = 'student';
const MODE_CLASS   = 'class';

export default function AttendanceHistoryPage() {
    const toast = useToast();

    const [mode,       setMode]       = useState(MODE_STUDENT);
    const [subjects,   setSubjects]   = useState([]);
    const [classes,    setClasses]    = useState([]);
    const [subjectId,  setSubjectId]  = useState('');
    const [classId,    setClassId]    = useState('');
    const [month,      setMonth]      = useState('');
    const [year,       setYear]       = useState(currentYear);
    const [records,    setRecords]    = useState([]);
    const [total,      setTotal]      = useState(0);
    const [pages,      setPages]      = useState(0);
    const [page,       setPage]       = useState(0);
    const [loading,    setLoading]    = useState(false);
    const [exporting,  setExporting]  = useState(false);
    const [trigger,    setTrigger]    = useState(0);

    // Thống kê tổng (toàn bộ kết quả lọc, không phụ thuộc trang)
    const [overallStats, setOverallStats] = useState(EMPTY_STATS);

    // Gán phép
    const [excuseTarget, setExcuseTarget] = useState(null);
    const [excuseReason, setExcuseReason] = useState('');
    const [excusing,     setExcusing]     = useState(false);

    // Xem lý do
    const [viewTarget, setViewTarget] = useState(null);

    // Bỏ gán phép
    const [cancelTarget, setCancelTarget] = useState(null);
    const [cancelling,   setCancelling]   = useState(false);

    useEffect(() => {
        api.get('/subjects', { params: { page: 0, size: 999 } })
            .then(r => setSubjects(r.data.content ?? []))
            .catch(() => {});
        const mergeClasses = (incoming) => setClasses(prev => {
            const byId = new Map(prev.map(c => [String(c.id), c]));
            (incoming ?? []).forEach(c => byId.set(String(c.id), { ...byId.get(String(c.id)), ...c }));
            return Array.from(byId.values());
        });
        api.get('/classes', { params: { page: 0, size: 999 } })
            .then(r => mergeClasses(r.data.content ?? []))
            .catch(() => {});
        api.get('/attendance/history/classes')
            .then(r => mergeClasses(r.data ?? []))
            .catch(() => {});
    }, []);

    const switchMode = (m) => {
        setMode(m);
        setSubjectId('');
        setClassId('');
    };

    const activeKey = mode === MODE_STUDENT ? subjectId : classId;

    useEffect(() => { setPage(0); setTrigger(v => v + 1); }, [subjectId, classId, mode, month, year]);

    // ── Danh sách bản ghi (phân trang) ──────────────────────────────────────
    useEffect(() => {
        if (!activeKey) {
            setRecords([]); setTotal(0); setPages(0);
            return;
        }
        let cancelled = false;
        setLoading(true);
        const params = { page, size: PAGE_SIZE };
        if (mode === MODE_STUDENT) params.subjectId = subjectId;
        else                       params.classId   = classId;
        if (month) params.month = month;
        if (year)  params.year  = year;

        api.get('/attendance/history', { params })
            .then(res => {
                if (cancelled) return;
                setRecords(res.data.content ?? []);
                setPages(res.data.totalPages    ?? 0);
                setTotal(res.data.totalElements ?? 0);
            })
            .catch(() => { if (!cancelled) setRecords([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [mode, subjectId, classId, month, year, page, trigger]);

    // ── Thống kê tổng (không phân trang, độc lập với "page") ────────────────
    useEffect(() => {
        if (!activeKey) {
            setOverallStats(EMPTY_STATS);
            return;
        }
        let cancelled = false;
        const params = {};
        if (mode === MODE_STUDENT) params.subjectId = subjectId;
        else                       params.classId   = classId;
        if (month) params.month = month;
        if (year)  params.year  = year;

        api.get('/attendance/history/stats', { params })
            .then(res => { if (!cancelled) setOverallStats(res.data); })
            .catch(() => { if (!cancelled) setOverallStats(EMPTY_STATS); });
        return () => { cancelled = true; };
    }, [mode, subjectId, classId, month, year, trigger]);

    const handleExport = async () => {
        if (!activeKey) { toast.warning(mode === MODE_STUDENT ? 'Chọn sinh viên trước!' : 'Chọn lớp học trước!'); return; }
        setExporting(true);
        try {
            const params = {};
            if (mode === MODE_STUDENT) params.subjectId = subjectId;
            else                       params.classId   = classId;
            if (month) params.month = month;
            if (year)  params.year  = year;

            const res  = await api.get('/attendance/history/export', { params, responseType: 'blob' });
            const url  = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href  = url;

            let name;
            if (mode === MODE_STUDENT) {
                const sub = subjects.find(s => String(s.id) === String(subjectId));
                name = sub?.fullName?.replace(/\s+/g, '_') || subjectId;
            } else {
                const cls = classes.find(c => String(c.id) === String(classId));
                name = cls?.name?.replace(/\s+/g, '_') || classId;
            }
            link.setAttribute('download', `lichsu_${name}${month ? `_T${month}` : ''}_${year}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
            toast.success('Xuất Excel thành công!');
        } catch {
            toast.error('Xuất Excel thất bại!');
        }
        setExporting(false);
    };

    // ── Gán phép ─────────────────────────────────────────────────────────────
    const openExcuseModal = (record) => {
        setExcuseTarget(record);
        setExcuseReason('');
    };

    const closeExcuseModal = () => {
        if (excusing) return;
        setExcuseTarget(null);
    };

    const submitExcuse = async () => {
        if (!excuseTarget) return;
        setExcusing(true);
        try {
            await api.post('/attendance/excuse', {
                sessionId: excuseTarget.sessionId,
                subjectId: excuseTarget.subjectId,
                reason: excuseReason.trim() || null,
            });
            toast.success('Đã gán có phép!');
            setExcuseTarget(null);
            setTrigger(v => v + 1);
        } catch {
            toast.error('Gán phép thất bại!');
        }
        setExcusing(false);
    };

    // ── Xem lý do ────────────────────────────────────────────────────────────
    const openViewReason  = (record) => setViewTarget(record);
    const closeViewReason = () => setViewTarget(null);

    // ── Bỏ gán phép (EXCUSED -> ABSENT) ─────────────────────────────────────
    const openCancelConfirm = (record) => setCancelTarget(record);
    const closeCancelConfirm = () => {
        if (cancelling) return;
        setCancelTarget(null);
    };

    const confirmCancelExcuse = async () => {
        if (!cancelTarget) return;
        setCancelling(true);
        try {
            await api.post('/attendance/cancel-excuse', {
                sessionId: cancelTarget.sessionId,
                subjectId: cancelTarget.subjectId,
            });
            toast.success('Đã bỏ gán có phép, chuyển về vắng mặt!');
            setCancelTarget(null);
            setTrigger(v => v + 1);
        } catch {
            toast.error('Bỏ gán thất bại!');
        }
        setCancelling(false);
    };

    const fmtDT = (dt) => dt ? new Date(dt).toLocaleString('vi-VN') : '—';
    const selectedSubject = subjects.find(s => String(s.id) === String(subjectId));
    const selectedClass   = classes.find(c => String(c.id) === String(classId));
    const showSubjectColumn = mode === MODE_CLASS;
    const colSpan = showSubjectColumn ? 9 : 8;

    return (
        <div className="ah-page">

            <div className="ah-header">
                <div>
                    <h2 className="ah-title">Lịch sử Điểm danh</h2>
                    <p className="ah-sub">
                        {mode === MODE_STUDENT
                            ? (selectedSubject
                                ? `${selectedSubject.fullName} · ${selectedSubject.studentCode || ''} · Tổng ${total} bản ghi`
                                : 'Chọn sinh viên để xem lịch sử điểm danh')
                            : (selectedClass
                                ? `Lớp ${selectedClass.name} · Tổng ${total} bản ghi`
                                : 'Chọn lớp học để xem lịch sử điểm danh cả lớp')}
                    </p>
                </div>
                <button className="ah-export-btn" onClick={handleExport} disabled={exporting || !activeKey}>
                    <IconDownload />
                    {exporting ? 'Đang xuất...' : 'Xuất Excel'}
                </button>
            </div>

            <div className="ah-mode-tabs">
                <button
                    className={`ah-mode-tab ${mode === MODE_STUDENT ? 'active' : ''}`}
                    onClick={() => switchMode(MODE_STUDENT)}>
                    Theo sinh viên
                </button>
                <button
                    className={`ah-mode-tab ${mode === MODE_CLASS ? 'active' : ''}`}
                    onClick={() => switchMode(MODE_CLASS)}>
                    Theo lớp học
                </button>
            </div>

            <div className="ah-filters">
                {mode === MODE_STUDENT ? (
                    <>
                        <span className="ah-filter-label">Sinh viên</span>
                        <SubjectDropdown subjects={subjects} selectedId={subjectId} onSelect={setSubjectId} />
                    </>
                ) : (
                    <>
                        <span className="ah-filter-label">Lớp học</span>
                        <select className="ah-select" style={{ flex: 1, maxWidth: 300 }}
                            value={classId} onChange={e => setClassId(e.target.value)}>
                            <option value="">— Chọn lớp —</option>
                            {classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                        </select>
                    </>
                )}

                <div className="ah-divider" />
                <span className="ah-filter-label">Tháng</span>
                <select className="ah-select" value={month} onChange={e => setMonth(e.target.value)}>
                    {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>

                <span className="ah-filter-label">Năm</span>
                <select className="ah-select" value={year} onChange={e => setYear(e.target.value)}>
                    {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                </select>

                {(month || year !== currentYear) && (
                    <button className="ah-reset-btn" onClick={() => { setMonth(''); setYear(currentYear); }}>
                        Đặt lại
                    </button>
                )}
            </div>

            {activeKey && (
                <div className="ah-stats">
                    {STAT_ITEMS.map(s => (
                        <div key={s.key} className="ah-stat" style={{ '--c': s.color }}>
                            <div className="ah-stat__value">{overallStats[s.key]}</div>
                            <div className="ah-stat__label">{s.label}</div>
                            <div className="ah-stat__note">trên {overallStats.total} bản ghi</div>
                        </div>
                    ))}
                </div>
            )}

            <div className="ah-table-wrap">
                <table className="ah-table">
                    <thead>
                        <tr>
                            <th style={{ width: 44 }}>STT</th>
                            {showSubjectColumn && <th style={{ width: 160 }}>Sinh viên</th>}
                            <th>Buổi điểm danh</th>
                            <th style={{ width: 130 }}>Địa điểm</th>
                            <th style={{ width: 155 }}>TG bắt đầu</th>
                            <th style={{ width: 155 }}>TG điểm danh</th>
                            <th style={{ width: 120 }}>Trạng thái</th>
                            <th style={{ width: 95 }}>Phương thức</th>
                            <th style={{ width: 110 }}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && (
                            <tr><td colSpan={colSpan} className="ah-empty">Đang tải...</td></tr>
                        )}

                        {!loading && !activeKey && (
                            <tr><td colSpan={colSpan} className="ah-empty">
                                {mode === MODE_STUDENT ? 'Chọn sinh viên để xem lịch sử điểm danh' : 'Chọn lớp học để xem lịch sử điểm danh cả lớp'}
                            </td></tr>
                        )}

                        {!loading && activeKey && records.length === 0 && (
                            <tr><td colSpan={colSpan} className="ah-empty">Chưa có bản ghi điểm danh nào</td></tr>
                        )}

                        {!loading && records.map((r, i) => {
                            const st = STATUS_MAP[r.attendanceStatus] || { label: r.attendanceStatus, cls: 'present' };
                            return (
                                <tr key={r.id ?? `${r.sessionId}-${r.subjectId}`}>
                                    <td style={{ color: '#8a9bb0', fontSize: 12, textAlign: 'center' }}>
                                        {page * PAGE_SIZE + i + 1}
                                    </td>
                                    {showSubjectColumn && (
                                        <td>
                                            <div style={{ fontWeight: 600, color: '#0d1b2a' }}>{r.subjectFullName || '—'}</div>
                                            {r.subjectStudentCode && (
                                                <div style={{ fontSize: 12, color: '#8a9bb0' }}>{r.subjectStudentCode}</div>
                                            )}
                                        </td>
                                    )}
                                    <td>
                                        <div style={{ fontWeight: 600, color: '#0d1b2a', marginBottom: 2 }}>
                                            {r.sessionName || '—'}
                                        </div>
                                        {r.classRoomName && !showSubjectColumn && (
                                            <div style={{ fontSize: 12, color: '#8a9bb0' }}>{r.classRoomName}</div>
                                        )}
                                    </td>
                                    <td style={{ color: '#4a5568', fontSize: 13 }}>{r.sessionLocation || '—'}</td>
                                    <td style={{ color: '#4a5568', fontSize: 13 }}>{fmtDT(r.sessionStartTime)}</td>
                                    <td style={{ color: '#0d1b2a', fontSize: 13, fontWeight: 500 }}>{fmtDT(r.checkedAt)}</td>
                                    <td><span className={`ah-badge ${st.cls}`}>{st.label}</span></td>
                                    <td>
                                        <span style={{ fontSize: 12, background: '#f0f4f8', color: '#4a5568', padding: '2px 8px', borderRadius: 12, fontWeight: 500 }}>
                                            {r.method || 'FACE'}
                                        </span>
                                    </td>
                                    <td style={{ textAlign: 'center' }}>
                                        {r.attendanceStatus === 'ABSENT' && (
                                            <button
                                                className="ah-action-btn ah-action-btn--excuse"
                                                onClick={() => openExcuseModal(r)}
                                            >
                                                Gán phép
                                            </button>
                                        )}

                                        {r.attendanceStatus === 'EXCUSED' && (
                                            <div className="ah-action-group">
                                                <button
                                                    title="Xem lý do"
                                                    className="ah-action-btn ah-action-btn--view ah-action-btn--icon"
                                                    onClick={() => openViewReason(r)}
                                                >
                                                    <IconEye />
                                                </button>
                                                <button
                                                    className="ah-action-btn ah-action-btn--cancel"
                                                    onClick={() => openCancelConfirm(r)}
                                                >
                                                    Bỏ gán
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <Pager current={page} total={pages} onChange={setPage} />

            <ExcuseModal
                target={excuseTarget}
                reason={excuseReason}
                onReasonChange={setExcuseReason}
                submitting={excusing}
                onCancel={closeExcuseModal}
                onConfirm={submitExcuse}
            />

            <ViewReasonModal
                target={viewTarget}
                onClose={closeViewReason}
            />

            <CancelExcuseModal
                target={cancelTarget}
                submitting={cancelling}
                onCancel={closeCancelConfirm}
                onConfirm={confirmCancelExcuse}
            />
        </div>
    );
}