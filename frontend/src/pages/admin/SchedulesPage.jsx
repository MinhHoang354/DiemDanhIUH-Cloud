import { useState, useEffect } from 'react';
import api from '../../api/axios';
import { useToast } from '../../components/Toast';
import './SchedulesPage.css';
import { IconEdit, IconPause, IconPlaySm, IconTrash } from '../../components/ActionIcons';

const PAGE_SIZE = 6;

const DAY_OPTIONS = [
    { value: 'MONDAY',    label: 'Thứ 2' },
    { value: 'TUESDAY',   label: 'Thứ 3' },
    { value: 'WEDNESDAY', label: 'Thứ 4' },
    { value: 'THURSDAY',  label: 'Thứ 5' },
    { value: 'FRIDAY',    label: 'Thứ 6' },
    { value: 'SATURDAY',  label: 'Thứ 7' },
    { value: 'SUNDAY',    label: 'Chủ nhật' },
];

const DAY_COLORS = {
    MONDAY:    '#3949ab', TUESDAY:  '#1565c0', WEDNESDAY: '#00695c',
    THURSDAY:  '#6a1b9a', FRIDAY:   '#c62828', SATURDAY:  '#e65100',
    SUNDAY:    '#ad1457',
};

const empty = {
    name:'', classRoomId:'', dayOfWeek:'',
    startTime:'', endTime:'', location:'',
    validFrom:'', validTo:'',
};

const Btn = ({ variant='default', size='md', onClick, title, children, disabled }) => {
    const vs = {
        default: { background:'#eee',    color:'#333',    border:'1.5px solid transparent' },
        blue:    { background:'#1565c0', color:'#fff',    border:'1.5px solid #1565c0'     },
        green:   { background:'#2e7d32', color:'#fff',    border:'1.5px solid #2e7d32'     },
        red:     { background:'#c62828', color:'#fff',    border:'1.5px solid #c62828'     },
        orange:  { background:'#e65100', color:'#fff',    border:'1.5px solid #e65100'     },
        ghost:   { background:'#f0f7ff', color:'#1565c0', border:'1px solid #bbdefb'       },
        teal:    { background:'#e0f7fa', color:'#00695c', border:'1px solid #80deea'       },
    };
    const ss = { md:{ padding:'8px 16px', fontSize:14 }, sm:{ padding:'5px 9px', fontSize:12 } };
    return (
        <button onClick={onClick} title={title} disabled={disabled}
            style={{ display:'inline-flex', alignItems:'center', gap:5, borderRadius:7,
                fontFamily:'inherit', fontWeight:600,
                cursor: disabled ? 'default' : 'pointer',
                opacity: disabled ? 0.5 : 1,
                transition:'all 0.18s', ...vs[variant], ...ss[size] }}>
            {children}
        </button>
    );
};

function Modal({ title, onClose, children }) {
    return (
        <div className="sch-modal-overlay">
            <div className="sch-modal">
                <div className="sch-modal-header">
                    <h3>{title}</h3>
                    <button className="sch-modal-close" onClick={onClose}>×</button>
                </div>
                {children}
            </div>
        </div>
    );
}

function Pager({ current, total, onChange }) {
    if (total <= 1) return null;
    return (
        <div className="sch-pager">
            <button className="sch-pager__btn" disabled={current===0} onClick={() => onChange(current-1)}>‹</button>
            {Array.from({ length: total }, (_, i) => (
                <button key={i} className={`sch-pager__btn ${i===current?'active':''}`} onClick={() => onChange(i)}>{i+1}</button>
            ))}
            <button className="sch-pager__btn" disabled={current===total-1} onClick={() => onChange(current+1)}>›</button>
        </div>
    );
}

function IconCalendar() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" style={{ width:15, height:15 }}>
            <rect x="3" y="4" width="18" height="18" rx="2"/>
            <line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8"  y1="2" x2="8"  y2="6"/>
            <line x1="3"  y1="10" x2="21" y2="10"/>
        </svg>
    );
}

export default function SchedulesPage() {
    const toast = useToast();

    const [items,      setItems]      = useState([]);
    const [total,      setTotal]      = useState(0);
    const [pages,      setPages]      = useState(0);
    const [page,       setPage]       = useState(0);
    const [search,     setSearch]     = useState('');
    const [classId,    setClassId]    = useState('');
    const [classes,    setClasses]    = useState([]);
    const [loading,    setLoading]    = useState(false);
    const [modal,      setModal]      = useState(false);
    const [editId,     setEditId]     = useState(null);
    const [form,       setForm]       = useState({ ...empty });
    const [error,      setError]      = useState('');
    const [trigger,    setTrigger]    = useState(0);
    const [genDays,    setGenDays]    = useState(7);
    const [generating, setGenerating] = useState(false);

    const refresh = () => setTrigger(v => v + 1);

    useEffect(() => {
        api.get('/classes', { params: { page:0, size:999 } })
            .then(r => setClasses(r.data.content ?? []))
            .catch(() => {});
    }, []);

    useEffect(() => { setPage(0); }, [search, classId]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        const params = { search, page, size: PAGE_SIZE };
        if (classId) params.classId = classId;

        api.get('/schedules', { params })
            .then(res => {
                if (cancelled) return;
                setItems(res.data.content       ?? []);
                setPages(res.data.totalPages    ?? 0);
                setTotal(res.data.totalElements ?? 0);
            })
            .catch(() => { if (!cancelled) setItems([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [search, classId, page, trigger]);

    const openAdd = () => {
        setForm({ ...empty, classRoomId: classes[0]?.id ? String(classes[0].id) : '' });
        setEditId(null); setError(''); setModal(true);
    };

    const openEdit = (s) => {
        setForm({
            name:        s.name        || '',
            classRoomId: s.classRoomId ? String(s.classRoomId) : '',
            dayOfWeek:   s.dayOfWeek   || '',
            startTime:   s.startTime   || '',
            endTime:     s.endTime     || '',
            location:    s.location    || '',
            validFrom:   s.validFrom   || '',
            validTo:     s.validTo     || '',
        });
        setEditId(s.id); setError(''); setModal(true);
    };

    const close = () => { setModal(false); setError(''); };

    const submit = async () => {
        if (!form.name?.trim())   { setError('Tên lịch không được để trống!');  return; }
        if (!form.classRoomId)    { setError('Vui lòng chọn lớp học cho lịch điểm danh!'); return; }
        if (!form.dayOfWeek)      { setError('Vui lòng chọn ngày trong tuần!'); return; }
        if (!form.startTime)      { setError('Giờ bắt đầu không được để trống!'); return; }
        if (form.endTime && form.endTime <= form.startTime) { setError('Giờ kết thúc phải sau giờ bắt đầu!'); return; }
        if (!form.validFrom)      { setError('Ngày bắt đầu không được để trống!'); return; }
        if (form.validTo && form.validTo < form.validFrom) { setError('Ngày kết thúc phải sau ngày bắt đầu!'); return; }

        const payload = {
            name:        form.name,
            classRoomId: form.classRoomId ? Number(form.classRoomId) : null,
            dayOfWeek:   form.dayOfWeek,
            startTime:   form.startTime || null,
            endTime:     form.endTime   || null,
            location:    form.location  || null,
            validFrom:   form.validFrom || null,
            validTo:     form.validTo   || null,
        };

        try {
            if (editId) {
                await api.put(`/schedules/${editId}`, payload);
                toast.success('Cập nhật lịch thành công!');
            } else {
                await api.post('/schedules', payload);
                toast.success('Thêm lịch thành công!');
            }
            close(); refresh();
        } catch (e) {
            const msg = e.response?.data?.message || 'Lỗi không xác định';
            setError(msg); toast.error(msg);
        }
    };

    const remove = async (s) => {
        if (!window.confirm(`Xóa lịch "${s.name}"?`)) return;
        try {
            await api.delete(`/schedules/${s.id}`);
            toast.success(`Đã xóa lịch "${s.name}"`);
            const newTotal = total - 1;
            const maxPage  = Math.max(0, Math.ceil(newTotal / PAGE_SIZE) - 1);
            const next     = Math.min(page, maxPage);
            if (next !== page) setPage(next); else refresh();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Xóa thất bại!');
        }
    };

    const toggleActive = async (s) => {
        try {
            await api.put(`/schedules/${s.id}/toggle`);
            toast.success(s.isActive ? `Đã tắt lịch "${s.name}"` : `Đã bật lịch "${s.name}"`);
            refresh();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Thao tác thất bại!');
        }
    };

    const handleGenerate = async () => {
        setGenerating(true);
        try {
            const res = await api.post('/schedules/generate', null, { params: { days: genDays } });
            toast.success(res.data.message || `Đã tạo ${res.data.count} buổi điểm danh!`);
        } catch (e) {
            toast.error(e.response?.data?.message || 'Sinh buổi thất bại!');
        }
        setGenerating(false);
    };

    const set  = (k, v) => setForm(p => ({ ...p, [k]: v }));
    const fmtT = (t)    => t ? t.slice(0, 5) : '—';
    
    const fmtD = (d) => {
    if (!d) return '—';
    return new Date(d + 'T00:00:00').toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric' });
};

    return (
        <div className="sch-page">

            <div className="sch-header">
                <div>
                    <h2 className="sch-title">Quản lý Lịch điểm danh</h2>
                    <p className="sch-sub">Tổng cộng {total} lịch · Hệ thống tự sinh buổi điểm danh mỗi ngày lúc 00:01</p>
                </div>
            </div>

            {/* Toolbar */}
            <div className="sch-toolbar">
                <div className="sch-toolbar__left">
                    <input className="sch-input" style={{ flex:1, minWidth:200, maxWidth:280 }}
                        placeholder="Tìm tên, địa điểm..."
                        value={search} onChange={e => setSearch(e.target.value)} />
                    <select className="sch-select" value={classId} onChange={e => setClassId(e.target.value)}>
                        <option value="">Tất cả lớp</option>
                        {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                <Btn variant="green" onClick={openAdd}>+ Thêm lịch</Btn>

                </div>
            </div>

            {/* Generate box */}
            <div className="sch-generate-box">
                <IconCalendar />
                <span>Sinh buổi điểm danh thủ công cho</span>
                <select className="sch-select" style={{ minWidth:120 }}
                    value={genDays} onChange={e => setGenDays(Number(e.target.value))}>
                    <option value={1}>1 ngày tới</option>
                    <option value={7}>7 ngày tới</option>
                    <option value={14}>14 ngày tới</option>
                    <option value={30}>30 ngày tới</option>
                </select>
                <Btn variant="teal" onClick={handleGenerate} disabled={generating}>
                    <IconCalendar />
                    {generating ? 'Đang sinh...' : 'Sinh buổi'}
                </Btn>
                <span style={{ fontSize:12, color:'#b0bec5' }}>
                    · Hệ thống cũng tự động sinh mỗi ngày lúc 00:01
                </span>
            </div>

            {/* Table */}
            <div className="sch-table-wrap">
                <table className="sch-table">
                    <thead>
                        <tr>
                            <th style={{ width:180 }}>Tên lịch</th>
                            <th style={{ width:120 }}>Lớp</th>
                            <th style={{ width:100 }}>Ngày học</th>
                            <th style={{ width:100 }}>Giờ bắt đầu</th>
                            <th style={{ width:100 }}>Giờ kết thúc</th>
                            <th style={{ width:120 }}>Địa điểm</th>
                            <th style={{ width:110 }}>Hiệu lực từ</th>
                            <th style={{ width:110 }}>Đến ngày</th>
                            <th style={{ width:90  }}>Trạng thái</th>
                            <th style={{ width:130 }}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && <tr><td colSpan={10} className="sch-empty">Đang tải...</td></tr>}
                        {!loading && items.map(s => (
                            <tr key={s.id}>
                                <td>
                                    <div style={{ fontWeight:600, color:'#0d1b2a' }}>{s.name}</div>
                                </td>
                                <td>
                                    {s.classRoomName
                                        ? <span style={{ background:'#e3f2fd', color:'#1565c0', padding:'2px 8px', borderRadius:12, fontSize:12, fontWeight:600 }}>{s.classRoomName}</span>
                                        : <span style={{ color:'#b0bec5' }}>—</span>}
                                </td>
                                <td>
                                    <span className="sch-day-badge"
                                        style={{ background: DAY_COLORS[s.dayOfWeek] + '20', color: DAY_COLORS[s.dayOfWeek] }}>
                                        {s.dayOfWeekLabel || s.dayOfWeek}
                                    </span>
                                </td>
                                <td style={{ color:'#0d1b2a', fontWeight:600 }}>{fmtT(s.startTime)}</td>
                                <td style={{ color:'#4a5568' }}>{fmtT(s.endTime)}</td>
                                <td style={{ color:'#4a5568', fontSize:13 }}>{s.location || '—'}</td>
                                <td style={{ color:'#4a5568', fontSize:13 }}>{fmtD(s.validFrom)}</td>
                                <td style={{ color:'#4a5568', fontSize:13 }}>{fmtD(s.validTo)}</td>
                                <td>
                                    <span className={`sch-active ${s.isActive ? 'on' : 'off'}`}>
                                        {s.isActive ? 'Bật' : 'Tắt'}
                                    </span>
                                </td>
                                <td>
                                    <div className="sch-actions">
                                        <Btn variant="ghost"  size="sm" onClick={() => openEdit(s)}     title="Sửa"><IconEdit /></Btn>
                                        <Btn variant={s.isActive ? 'orange' : 'teal'} size="sm"
                                            onClick={() => toggleActive(s)}
                                            title={s.isActive ? 'Tắt lịch' : 'Bật lịch'}>
                                            {s.isActive ? <IconPause /> : <IconPlaySm />}
                                        </Btn>
                                        <Btn variant="red" size="sm" onClick={() => remove(s)} title="Xóa"><IconTrash /></Btn>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {!loading && items.length === 0 && (
                            <tr><td colSpan={10} className="sch-empty">
                                {search || classId ? 'Không tìm thấy kết quả' : 'Chưa có lịch nào'}
                            </td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <Pager current={page} total={pages} onChange={setPage} />

            {/* Modal thêm/sửa */}
            {modal && (
                <Modal title={editId ? 'Sửa lịch học' : 'Thêm lịch điểm danh tự động'} onClose={close}>
                    {error && <div className="sch-error">{error}</div>}
                    <div className="sch-form-grid">
                        <div className="sch-form-field sch-span2">
                            <label className="sch-label">Tên *</label>
                            <input className="sch-input" placeholder="VD: Lịch điểm danh buổi sáng - SE02637"
                                value={form.name} onChange={e => set('name', e.target.value)} />
                        </div>
                        <div className="sch-form-field">
                            <label className="sch-label">Lớp học *</label>
                            <select className="sch-input" value={form.classRoomId} onChange={e => set('classRoomId', e.target.value)}>
                                <option value="">— Chọn lớp —</option>
                                {classes.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                            </select>
                        </div>
                        <div className="sch-form-field">
                            <label className="sch-label">Ngày trong tuần *</label>
                            <select className="sch-input" value={form.dayOfWeek} onChange={e => set('dayOfWeek', e.target.value)}>
                                <option value="">— Chọn ngày —</option>
                                {DAY_OPTIONS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                            </select>
                        </div>
                        <div className="sch-form-field">
                            <label className="sch-label">Giờ bắt đầu *</label>
                            <input type="time" className="sch-input"
                                value={form.startTime} onChange={e => set('startTime', e.target.value)} />
                        </div>
                        <div className="sch-form-field">
                            <label className="sch-label">Giờ kết thúc</label>
                            <input type="time" className="sch-input"
                                value={form.endTime} onChange={e => set('endTime', e.target.value)} />
                        </div>
                        <div className="sch-form-field sch-span2">
                            <label className="sch-label">Địa điểm</label>
                            <input className="sch-input" placeholder="VD: Phòng 101, Tầng 2"
                                value={form.location} onChange={e => set('location', e.target.value)} />
                        </div>
                        <div className="sch-form-field">
                            <label className="sch-label">Hiệu lực từ ngày *</label>
                            <input type="date" className="sch-input"
                                value={form.validFrom} onChange={e => set('validFrom', e.target.value)} />
                        </div>
                        <div className="sch-form-field">
                            <label className="sch-label">Đến ngày</label>
                            <input type="date" className="sch-input"
                                value={form.validTo} onChange={e => set('validTo', e.target.value)} />
                        </div>
                    </div>
                    <div className="sch-modal-footer">
                        <Btn onClick={close}>Hủy</Btn>
                        <Btn variant="blue" onClick={submit}>{editId ? 'Lưu thay đổi' : 'Thêm lịch'}</Btn>
                    </div>
                </Modal>
            )}
        </div>
    );
}