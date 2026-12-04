import { useState, useEffect } from 'react';
import api from '../../api/axios';
import { useToast } from '../../components/Toast';
import './SessionsPage.css';
import { useConfirm } from '../../components/ConfirmDialog';
import { IconEye, IconEdit, IconTrash, IconPlaySm } from '../../components/ActionIcons';

const PAGE_SIZE = 10;

const STATUS_LABELS = {
    PENDING: 'Chờ mở',
    OPEN:    'Đang mở',
    CLOSED:  'Đã đóng',
};

const ROSTER_LABELS = {
    PRESENT:     { label: 'Có mặt',        bg: '#e8f5e9', color: '#2e7d32' },
    LATE:        { label: 'Đi trễ',        bg: '#fff3e0', color: '#e65100' },
    EXCUSED:     { label: 'Có phép',       bg: '#e3f2fd', color: '#1565c0' },
    ABSENT:      { label: 'Vắng mặt',      bg: '#ffebee', color: '#c62828' },
    NOT_CHECKED: { label: 'Chưa điểm danh', bg: '#f1f5f9', color: '#475569' },
};

const validate = (f) => {
    if (!f.name?.trim())   return 'Tên buổi không được để trống!';
    if (!f.classRoomId)    return 'Vui lòng chọn lớp học cho buổi điểm danh!';
    if (!f.startTime)      return 'Thời gian bắt đầu không được để trống!';
    if (f.endTime && f.endTime <= f.startTime)
        return 'Thời gian kết thúc phải sau thời gian bắt đầu!';
    return null;
};

const localInputNow = (offsetMinutes = 0) => {
    const d = new Date(Date.now() + offsetMinutes * 60000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const empty = { name:'', location:'', startTime:'', endTime:'', classRoomId:'', openImmediately: true };

const Btn = ({ variant='default', size='md', onClick, title, children, disabled }) => {
    const vs = {
        default: { background:'#eee',    color:'#333',    border:'1.5px solid transparent' },
        blue:    { background:'#1565c0', color:'#fff',    border:'1.5px solid #1565c0'     },
        green:   { background:'#2e7d32', color:'#fff',    border:'1.5px solid #2e7d32'     },
        red:     { background:'#c62828', color:'#fff',    border:'1.5px solid #c62828'     },
        orange:  { background:'#e65100', color:'#fff',    border:'1.5px solid #e65100'     },
        ghost:   { background:'#f0f7ff', color:'#1565c0', border:'1px solid #bbdefb'       },
        teal:    { background:'#e0f2f1', color:'#00695c', border:'1px solid #80cbc4'       },
    };
    const ss = { md:{ padding:'8px 16px', fontSize:14 }, sm:{ padding:'5px 9px', fontSize:12 } };
    return (
        <button onClick={onClick} title={title} disabled={disabled}
            style={{ display:'inline-flex', alignItems:'center', gap:5, borderRadius:7,
                fontFamily:'inherit', fontWeight:600, cursor: disabled?'default':'pointer',
                transition:'all 0.18s', opacity: disabled ? 0.5 : 1,
                ...vs[variant], ...ss[size] }}>
            {children}
        </button>
    );
};

function Modal({ title, onClose, children }) {
    return (
        <div className="se-modal-overlay">
            <div className="se-modal">
                <div className="se-modal-header">
                    <h3>{title}</h3>
                    <button className="se-modal-close" onClick={onClose}>×</button>
                </div>
                {children}
            </div>
        </div>
    );
}

function Pager({ current, total, onChange }) {
    if (total <= 1) return null;
    return (
        <div className="se-pager">
            <button className="se-pager__btn" disabled={current===0} onClick={() => onChange(current-1)}>‹</button>
            {Array.from({ length: total }, (_, i) => (
                <button key={i} className={`se-pager__btn ${i===current?'active':''}`} onClick={() => onChange(i)}>{i+1}</button>
            ))}
            <button className="se-pager__btn" disabled={current===total-1} onClick={() => onChange(current+1)}>›</button>
        </div>
    );
}

// datetime-local value ↔ ISO string helpers
const toInputVal = (iso) => iso ? iso.slice(0, 16) : '';
const toISO      = (val) => val ? `${val}:00` : null;



export default function SessionsPage() {

    const closeExpired = async () => {
    const ok = await confirm({
        title: 'Đóng các buổi quá hạn',
        message: 'Đóng tất cả buổi điểm danh đang mở nhưng đã quá thời gian kết thúc?',
        confirmText: 'Đóng ngay',
        variant: 'danger',
    });
    if (!ok) return;
    try {
        const res = await api.put('/sessions/close-expired');
        const closed = res.data.closed ?? 0;
        if (closed > 0) toast.success(`Đã đóng ${closed} buổi quá hạn!`);
        else toast.info('Không có buổi nào quá hạn.');
        refresh();
    } catch (e) {
        toast.error(e.response?.data?.message || 'Thao tác thất bại!');
    }
};
    const toast = useToast();
    const confirm = useConfirm();
    const [items,    setItems]    = useState([]);
    const [total,    setTotal]    = useState(0);
    const [pages,    setPages]    = useState(0);
    const [page,     setPage]     = useState(0);
    const [search,   setSearch]   = useState('');
    const [status,   setStatus]   = useState('');
    const [classId,  setClassId]  = useState('');
    const [classes,  setClasses]  = useState([]);
    const [loading,  setLoading]  = useState(false);
    const [modal,    setModal]    = useState(false);
    const [editId,   setEditId]   = useState(null);
    const [form,     setForm]     = useState({ ...empty });
    const [error,    setError]    = useState('');
    const [viewing,  setViewing]  = useState(null);
    const [trigger,  setTrigger]  = useState(0);

    // Roster modal state (for managing large classes 50-300+ students)
    const [rosterSession, setRosterSession] = useState(null);
    const [rosterData,    setRosterData]    = useState(null);
    const [rosterSearch,  setRosterSearch]  = useState('');
    const [rosterStatus,  setRosterStatus]  = useState('ALL');
    const [rosterPage,    setRosterPage]    = useState(0);
    const [rosterLoading, setRosterLoading] = useState(false);
    const [rosterTick,    setRosterTick]    = useState(0);

    const refresh = () => setTrigger(v => v + 1);

    useEffect(() => {
        if (!rosterSession) return;
        let cancelled = false;
        setRosterLoading(true);
        const timer = setTimeout(() => {
            api.get(`/sessions/${rosterSession.id}/roster`, {
                params: { search: rosterSearch, status: rosterStatus, page: rosterPage, size: 15 }
            })
                .then(res => { if (!cancelled) setRosterData(res.data); })
                .catch(e => { if (!cancelled) toast.error(e.response?.data?.message || 'Không tải được danh sách điểm danh.'); })
                .finally(() => { if (!cancelled) setRosterLoading(false); });
        }, 200);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [rosterSession, rosterSearch, rosterStatus, rosterPage, rosterTick]);

    const openRoster = (s) => {
        setRosterSession(s);
        setRosterSearch('');
        setRosterStatus('ALL');
        setRosterPage(0);
        setRosterData(null);
    };

    const markManualStatus = async (subjectId, nextStatus) => {
        if (!rosterSession) return;
        try {
            await api.post('/attendance/manual', {
                sessionId: rosterSession.id,
                subjectId,
                status: nextStatus,
                note: nextStatus === 'EXCUSED' ? 'Giảng viên duyệt có phép' : null,
            });
            setRosterTick(v => v + 1);
            refresh();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Cập nhật thất bại!');
        }
    };

    useEffect(() => {
        api.get('/classes', { params: { page:0, size:999 } })
            .then(r => setClasses(r.data.content ?? []))
            .catch(() => {});
    }, []);

    useEffect(() => { setPage(0); }, [search, status, classId]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        const params = { search, status, page, size: PAGE_SIZE };
        if (classId) params.classId = classId;

        api.get('/sessions', { params })
            .then(res => {
                if (cancelled) return;
                setItems(res.data.content       ?? []);
                setPages(res.data.totalPages    ?? 0);
                setTotal(res.data.totalElements ?? 0);
            })
            .catch(() => { if (!cancelled) setItems([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [search, status, classId, page, trigger]);

    const openAdd = () => {
        setForm({
            ...empty,
            startTime: localInputNow(0),
            endTime: localInputNow(120),
            classRoomId: classes[0]?.id ? String(classes[0].id) : '',
            openImmediately: true,
        });
        setEditId(null); setError(''); setModal(true);
    };

    const openEdit = (s) => {
        setForm({
            name:            s.name        || '',
            location:        s.location    || '',
            startTime:       toInputVal(s.startTime),
            endTime:         toInputVal(s.endTime),
            classRoomId:     s.classRoomId ? String(s.classRoomId) : '',
            openImmediately: s.status === 'OPEN',
        });
        setEditId(s.id); setError(''); setModal(true);
    };

    const close = () => { setModal(false); setError(''); };

    const submit = async () => {
        const payload = {
            name:            form.name,
            location:        form.location,
            startTime:       toISO(form.startTime),
            endTime:         toISO(form.endTime)    || null,
            classRoomId:     form.classRoomId ? Number(form.classRoomId) : null,
            openImmediately: !editId ? Boolean(form.openImmediately) : undefined,
        };
        const err = validate(form);
        if (err) { setError(err); return; }
        try {
            if (editId) { await api.put(`/sessions/${editId}`, payload); toast.success('Cập nhật thành công!'); }
            else        { await api.post('/sessions', payload);           toast.success('Tạo buổi điểm danh thành công!'); }
            close(); refresh();
        } catch (e) {
            const msg = e.response?.data?.message || 'Lỗi không xác định';
            setError(msg); toast.error(msg);
        }
    };

const handleOpen = async (s) => {
    const ok = await confirm({
        title: 'Mở buổi điểm danh',
        message: `Mở buổi điểm danh "${s.name}"?`,
        confirmText: 'Mở buổi',
    });
    if (!ok) return;
    try { await api.put(`/sessions/${s.id}/open`); toast.success('Đã mở buổi điểm danh!'); refresh(); }
    catch (e) { toast.error(e.response?.data?.message || 'Thao tác thất bại!'); }
};

const handleClose = async (s) => {
    const ok = await confirm({
        title: 'Đóng buổi điểm danh',
        message: `Đóng buổi điểm danh "${s.name}"?`,
        confirmText: 'Đóng buổi',
        variant: 'danger',
    });
    if (!ok) return;
    try { await api.put(`/sessions/${s.id}/close`); toast.success('Đã đóng buổi điểm danh!'); refresh(); }
    catch (e) { toast.error(e.response?.data?.message || 'Thao tác thất bại!'); }
};
   const remove = async (s) => {
    const ok = await confirm({
        title: 'Xóa buổi điểm danh',
        message: `Xóa buổi "${s.name}"? Không thể hoàn tác!`,
        confirmText: 'Xóa',
        variant: 'danger',
    });
    if (!ok) return;
    try {
        await api.delete(`/sessions/${s.id}`);
        toast.success(`Đã xóa buổi "${s.name}"`);
        const newTotal = total - 1;
        const maxPage  = Math.max(0, Math.ceil(newTotal / PAGE_SIZE) - 1);
        const next     = Math.min(page, maxPage);
        if (next !== page) setPage(next); else refresh();
    } catch (e) { toast.error(e.response?.data?.message || 'Xóa thất bại!'); }
};

    const set   = (k, v) => setForm(p => ({ ...p, [k]: v }));
    const fmtDT = (dt) => {
    if (!dt) return '—';
    return new Date(dt).toLocaleString('vi-VN', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });
};

    return (
        <div className="se-page">

            <div className="se-header">
                <div>
                    <h2 className="se-title">Quản lý Buổi Điểm danh</h2>
                    <p className="se-sub">Tổng cộng {total} buổi điểm danh</p>
                </div>
            </div>

            <div className="se-toolbar">
                <div className="se-toolbar__left">
                    <input className="se-input se-search" placeholder="Tìm tên, địa điểm..."
                        value={search} onChange={e => setSearch(e.target.value)} />
                    <select className="se-status-filter" value={status} onChange={e => setStatus(e.target.value)}>
                        <option value="">Tất cả trạng thái</option>
                        <option value="PENDING">Chờ mở</option>
                        <option value="OPEN">Đang mở</option>
                        <option value="CLOSED">Đã đóng</option>
                    </select>
                    <select className="se-status-filter" value={classId} onChange={e => setClassId(e.target.value)}>
                        <option value="">Tất cả lớp</option>
                        {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                <Btn variant="green" onClick={openAdd}>+ Tạo buổi</Btn>
                <Btn variant="orange" onClick={closeExpired} title="Đóng tất cả buổi đang mở đã quá hạn">
    Đóng buổi quá hạn
</Btn>

                </div>
            </div>

            <div className="se-table-wrap">
                <table className="se-table">
                    <thead>
                        <tr>
                            <th style={{ width:200 }}>Tên buổi</th>
                            <th style={{ width:120 }}>Lớp</th>
                            <th style={{ width:130 }}>Địa điểm</th>
                            <th style={{ width:140 }}>Bắt đầu</th>
                            <th style={{ width:140 }}>Kết thúc</th>
                            <th style={{ width:110 }}>Trạng thái</th>
                            <th style={{ width:80  }}>Đã ĐD</th>
                            <th style={{ width:200 }}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && <tr><td colSpan={8} className="se-empty">Đang tải...</td></tr>}
                        {!loading && items.map(s => (
                            <tr key={s.id}>
                                <td>
                                    <div style={{ fontWeight:600, color:'#0d1b2a' }}>{s.name}</div>
                                    {s.createdByUsername && (
                                        <div style={{ fontSize:11, color:'#b0bec5', marginTop:2 }}>Tạo bởi {s.createdByUsername}</div>
                                    )}
                                </td>
                                <td>
                                    {s.classRoomName
                                        ? <span style={{ background:'#e3f2fd', color:'#1565c0', padding:'2px 8px', borderRadius:12, fontSize:12, fontWeight:600 }}>{s.classRoomName}</span>
                                        : <span style={{ color:'#b0bec5' }}>—</span>}
                                </td>
                                <td style={{ color:'#4a5568', fontSize:13 }}>{s.location || '—'}</td>
                                <td style={{ color:'#4a5568', fontSize:13 }}>{fmtDT(s.startTime)}</td>
                                <td style={{ color:'#4a5568', fontSize:13 }}>{fmtDT(s.endTime)}</td>
                                <td>
                                    <span className={`se-status ${s.status}`}>
                                        <span className="se-dot" />
                                        {STATUS_LABELS[s.status] || s.status}
                                    </span>
                                </td>
                                <td style={{ textAlign:'center', fontWeight:700, color:'#1565c0' }}>
                                    {s.presentCount ?? s.totalRecords ?? 0}
                                    {s.totalEnrolled > 0 ? ` / ${s.totalEnrolled}` : ''}
                                </td>
                                <td>
                                    <div className="se-actions">
                                        <Btn variant="ghost" size="sm" onClick={() => openRoster(s)} title="Danh sách điểm danh">DS</Btn>
                                        <Btn variant="ghost" size="sm" onClick={() => setViewing(s)} title="Xem"><IconEye /></Btn>
                                        {s.status === 'PENDING' && (
                                            <Btn variant="teal" size="sm" onClick={() => handleOpen(s)} title="Mở"><IconPlaySm /></Btn>
                                        )}
                                        {s.status === 'OPEN' && (
                                            <Btn variant="orange" size="sm" onClick={() => handleClose(s)} title="Đóng">Đóng</Btn>
                                        )}
                                        {s.status !== 'CLOSED' && (
                                            <Btn variant="blue" size="sm" onClick={() => openEdit(s)} title="Sửa"><IconEdit /></Btn>
                                        )}
                                        <Btn variant="red" size="sm" onClick={() => remove(s)} title="Xóa"
                                            disabled={s.status === 'OPEN'}><IconTrash /></Btn>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {!loading && items.length === 0 && (
                            <tr><td colSpan={8} className="se-empty">
                                {search || status || classId ? 'Không tìm thấy kết quả' : 'Chưa có buổi điểm danh nào'}
                            </td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <Pager current={page} total={pages} onChange={setPage} />

            {/* Modal thêm/sửa */}
            {modal && (
                <Modal title={editId ? 'Sửa buổi điểm danh' : 'Tạo buổi điểm danh'} onClose={close}>
                    {error && <div className="se-error">{error}</div>}
                    <div className="se-form-grid">
                        <div className="se-form-field se-span2">
                            <label className="se-label">Tên buổi *</label>
                            <input className="se-input" placeholder="VD: Buổi sáng 18/03 - Toán"
                                value={form.name} onChange={e => set('name', e.target.value)} />
                        </div>
                        <div className="se-form-field">
                            <label className="se-label">Lớp học *</label>
                            <select className="se-input" value={form.classRoomId} onChange={e => set('classRoomId', e.target.value)}>
                                <option value="">— Chọn lớp học —</option>
                                {classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                            </select>
                        </div>
                        <div className="se-form-field">
                            <label className="se-label">Địa điểm</label>
                            <input className="se-input" placeholder="VD: Phòng 101"
                                value={form.location} onChange={e => set('location', e.target.value)} />
                        </div>
                        <div className="se-form-field">
                            <label className="se-label">Thời gian bắt đầu *</label>
                            <input type="datetime-local" className="se-input"
                                value={form.startTime} onChange={e => set('startTime', e.target.value)} />
                        </div>
                        <div className="se-form-field">
                            <label className="se-label">Thời gian kết thúc</label>
                            <input type="datetime-local" className="se-input"
                                value={form.endTime} onChange={e => set('endTime', e.target.value)} />
                        </div>
                        {!editId && (
                            <div className="se-form-field se-span2">
                                <label style={{ display:'flex', alignItems:'center', gap:8, fontSize:13.5, fontWeight:600, color:'#0f275c', cursor:'pointer' }}>
                                    <input
                                        type="checkbox"
                                        checked={Boolean(form.openImmediately)}
                                        onChange={e => set('openImmediately', e.target.checked)}
                                    />
                                    Mở điểm danh ngay sau khi tạo (sinh viên thấy buổi ngay lập tức)
                                </label>
                            </div>
                        )}
                    </div>
                    <div className="se-modal-footer">
                        <Btn onClick={close}>Hủy</Btn>
                        <Btn variant="blue" onClick={submit}>{editId ? 'Lưu thay đổi' : 'Tạo buổi'}</Btn>
                    </div>
                </Modal>
            )}

            {/* Modal xem chi tiết */}
            {viewing && (
                <Modal title="Chi tiết buổi điểm danh" onClose={() => setViewing(null)}>
                    <div className="se-detail-header">
                        <div className="se-detail-icon" style={{ background: viewing.status==='OPEN' ? 'linear-gradient(135deg,#2e7d32,#43a047)' : viewing.status==='CLOSED' ? '#f5f5f5' : 'linear-gradient(135deg,#6a1b9a,#8e24aa)' }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke={viewing.status==='CLOSED'?'#9e9e9e':'#fff'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width:24, height:24 }}>
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                                <line x1="16" y1="2" x2="16" y2="6"/>
                                <line x1="8"  y1="2" x2="8"  y2="6"/>
                                <line x1="3"  y1="10" x2="21" y2="10"/>
                            </svg>
                        </div>
                        <div>
                            <h3 className="se-detail-name">{viewing.name}</h3>
                            <span className={`se-status ${viewing.status}`}>
                                <span className="se-dot" />
                                {STATUS_LABELS[viewing.status] || viewing.status}
                            </span>
                        </div>
                    </div>
                    {[
                        { label: 'Lớp học',          value: viewing.classRoomName },
                        { label: 'Địa điểm',         value: viewing.location      },
                        { label: 'Thời gian bắt đầu', value: fmtDT(viewing.startTime) },
                        { label: 'Thời gian kết thúc',value: fmtDT(viewing.endTime)   },
                        { label: 'Số lượt điểm danh', value: `${viewing.totalRecords ?? 0} lượt` },
                        { label: 'Tạo bởi',           value: viewing.createdByUsername },
                        { label: 'Ngày tạo',          value: fmtDT(viewing.createdAt)  },
                    ].map(f => (
                        <div key={f.label} className="se-detail-row">
                            <span className="se-detail-label">{f.label}</span>
                            <span className="se-detail-value">{f.value || '—'}</span>
                        </div>
                    ))}
                    <div className="se-modal-footer">
                        <Btn onClick={() => setViewing(null)}>Đóng</Btn>
                        {viewing.status !== 'CLOSED' && (
                            <Btn variant="blue" onClick={() => { setViewing(null); openEdit(viewing); }}>Chỉnh sửa</Btn>
                        )}
                        {viewing.status === 'PENDING' && (
                            <Btn variant="teal" onClick={() => { setViewing(null); handleOpen(viewing); }}>Mở buổi</Btn>
                        )}
                        {viewing.status === 'OPEN' && (
                            <Btn variant="orange" onClick={() => { setViewing(null); handleClose(viewing); }}>Đóng buổi</Btn>
                        )}
                    </div>
                </Modal>
            )}

            {/* Modal danh sách điểm danh chi tiết (hỗ trợ lớp đông 50-300+ SV) */}
            {rosterSession && (
                <div className="se-modal-overlay">
                    <div className="se-modal" style={{ width: 860, maxWidth: '95vw' }}>
                        <div className="se-modal-header">
                            <h3>Điểm danh: {rosterSession.name} ({rosterSession.classRoomName || '—'})</h3>
                            <button className="se-modal-close" onClick={() => setRosterSession(null)}>×</button>
                        </div>
                        {rosterData && (
                            <div style={{ display:'grid', gridTemplateColumns:'repeat(5, 1fr)', gap:8, marginBottom:14 }}>
                                {[
                                    ['Sĩ số', rosterData.totalEnrolled, '#0f275c', '#eff6ff'],
                                    ['Có mặt', (rosterData.presentCount || 0) + (rosterData.lateCount || 0), '#2e7d32', '#e8f5e9'],
                                    ['Chưa ĐD', rosterData.notCheckedCount, '#475569', '#f1f5f9'],
                                    ['Có phép', rosterData.excusedCount, '#1565c0', '#e3f2fd'],
                                    ['Vắng', rosterData.absentCount, '#c62828', '#ffebee'],
                                ].map(([lbl, val, fg, bg]) => (
                                    <div key={lbl} style={{ background: bg, color: fg, borderRadius: 10, padding: '8px 10px', textAlign:'center' }}>
                                        <div style={{ fontSize: 18, fontWeight: 800 }}>{val ?? 0}</div>
                                        <div style={{ fontSize: 11.5, fontWeight: 600 }}>{lbl}</div>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div style={{ display:'flex', gap:8, marginBottom:12, flexWrap:'wrap' }}>
                            <input
                                className="se-input"
                                style={{ flex: 1, minWidth: 220 }}
                                placeholder="Tìm nhanh MSSV hoặc họ tên..."
                                value={rosterSearch}
                                onChange={e => { setRosterSearch(e.target.value); setRosterPage(0); }}
                            />
                            <select
                                className="se-status-filter"
                                value={rosterStatus}
                                onChange={e => { setRosterStatus(e.target.value); setRosterPage(0); }}
                            >
                                <option value="ALL">Tất cả trạng thái</option>
                                <option value="NOT_CHECKED">Chưa điểm danh</option>
                                <option value="PRESENT">Có mặt</option>
                                <option value="LATE">Đi trễ</option>
                                <option value="EXCUSED">Có phép</option>
                                <option value="ABSENT">Vắng mặt</option>
                            </select>
                            <Btn variant="ghost" size="sm" onClick={() => setRosterTick(v => v + 1)}>Làm mới</Btn>
                        </div>
                        <div style={{ maxHeight: 380, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 10 }}>
                            <table className="se-table" style={{ minWidth: 680 }}>
                                <thead>
                                    <tr>
                                        <th>MSSV</th>
                                        <th>Họ và tên</th>
                                        <th>Khuôn mặt</th>
                                        <th>Trạng thái</th>
                                        <th>Thao tác nhanh</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rosterLoading && <tr><td colSpan={5} className="se-empty">Đang tải...</td></tr>}
                                    {!rosterLoading && (rosterData?.content || []).map(item => {
                                        const st = ROSTER_LABELS[item.attendanceStatus] || ROSTER_LABELS.NOT_CHECKED;
                                        return (
                                            <tr key={item.subjectId}>
                                                <td style={{ fontWeight: 700, color: '#1565c0' }}>{item.studentCode || '—'}</td>
                                                <td>
                                                    <div style={{ fontWeight: 600, color: '#0d1b2a' }}>{item.fullName || '—'}</div>
                                                    {item.checkedAt && <div style={{ fontSize: 11, color: '#64748b' }}>{fmtDT(item.checkedAt)}</div>}
                                                </td>
                                                <td style={{ fontSize: 12, color: item.isTrained ? '#2e7d32' : '#b45309', fontWeight: 600 }}>
                                                    {item.isTrained ? 'Đã có mặt' : 'Chưa có mặt'}
                                                </td>
                                                <td>
                                                    <span style={{ background: st.bg, color: st.color, padding: '3px 9px', borderRadius: 12, fontSize: 12, fontWeight: 700 }}>
                                                        {st.label}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div style={{ display:'flex', gap:5 }}>
                                                        {item.attendanceStatus !== 'PRESENT' && (
                                                            <Btn variant="green" size="sm" onClick={() => markManualStatus(item.subjectId, 'PRESENT')}>Có mặt</Btn>
                                                        )}
                                                        {item.attendanceStatus !== 'EXCUSED' && (
                                                            <Btn variant="ghost" size="sm" onClick={() => markManualStatus(item.subjectId, 'EXCUSED')}>Có phép</Btn>
                                                        )}
                                                        {item.attendanceStatus !== 'ABSENT' && (
                                                            <Btn variant="red" size="sm" onClick={() => markManualStatus(item.subjectId, 'ABSENT')}>Vắng</Btn>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {!rosterLoading && (rosterData?.content || []).length === 0 && (
                                        <tr><td colSpan={5} className="se-empty">Không có sinh viên phù hợp.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pager current={rosterPage} total={rosterData?.totalPages || 0} onChange={setRosterPage} />
                    </div>
                </div>
            )}
        </div>
    );
} 