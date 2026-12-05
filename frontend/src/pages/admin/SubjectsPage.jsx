import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../../api/axios';
import { useToast } from '../../components/Toast';
import './SubjectsPage.css';
import { useConfirm } from '../../components/ConfirmDialog';
import FaceDataSection from './FaceDataSection';
import { IconEye, IconEdit, IconTrash } from '../../components/ActionIcons';
import { getApiOrigin } from '../../utils/serverConfig';

const PAGE_SIZE = 12;

const validate = (f) => {
    if (!f.fullName?.trim())    return 'Họ tên không được để trống!';
    if (!f.studentCode?.trim()) return 'Mã sinh viên không được để trống!';
    if (!/^\d{8}$/.test(f.studentCode.trim()))
        return 'Mã sinh viên phải gồm đúng 8 chữ số!';
    if (f.phone && !/^[0-9]+$/.test(f.phone.trim()))
        return 'Số điện thoại chỉ được chứa chữ số!';
    if (f.email && !/^[A-Za-z0-9+_.-]+@(.+)$/.test(f.email.trim()))
        return 'Email không hợp lệ!';
    return null;
};

const empty = {
    fullName:'', studentCode:'', dateOfBirth:'',
    phone:'', email:'', address:'', notes:'', linkedUsername:''
};

// ---------- avatar helpers ----------
const avatarSrc = (url) => (url ? (url.startsWith('http') ? url : `${getApiOrigin()}${url}`) : null);

function AvatarBox({ url, name, size = 40, radius = '50%' }) {
    const initials = (name || '?').trim().split(' ').filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase();
    const src = avatarSrc(url);
    return (
        <div style={{
            width: size, height: size, borderRadius: radius,
            overflow: 'hidden', flexShrink: 0,
            background: src ? 'transparent' : '#eef3f8',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid #e2e8f0', color: '#8a9bb0', fontWeight: 600,
            fontSize: size * 0.35,
        }}>
            {src
                ? <img src={src} alt={name} style={{ width:'100%', height:'100%', objectFit:'cover' }} />
                : (initials || '?')}
        </div>
    );
}

function Modal({ title, onClose, children, wide }) {
    return (
        <div className="ap-modal-overlay">
            <div className="ap-modal" style={{ width: wide ? 680 : 560 }}>
                <div className="ap-modal-header">
                    <h3>{title}</h3>
                    <button className="ap-modal-close" onClick={onClose}>×</button>
                </div>
                {children}
            </div>
        </div>
    );
}

function Pager({ current, total, onChange }) {
    if (total <= 1) return null;
    const pages = Array.from({ length: total }, (_, i) => i);
    return (
        <div className="ap-pager">
            <button className="ap-pager__btn" disabled={current===0} onClick={() => onChange(current-1)}>‹</button>
            {pages.map(i => (
                <button key={i} className={`ap-pager__btn ${i===current?'active':''}`} onClick={() => onChange(i)}>
                    {i+1}
                </button>
            ))}
            <button className="ap-pager__btn" disabled={current===total-1} onClick={() => onChange(current+1)}>›</button>
        </div>
    );
}

export default function SubjectsPage() {
    const toast = useToast();
    const confirm = useConfirm();
    const [items,   setItems]   = useState([]);
    const [total,   setTotal]   = useState(0);
    const [pages,   setPages]   = useState(0);
    const [page,    setPage]    = useState(0);
    const [search,  setSearch]  = useState('');
    const [classId, setClassId] = useState('');
    const [trainedFilter, setTrainedFilter] = useState('');
    const [classes, setClasses] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modal,   setModal]   = useState(false);
    const [editId,  setEditId]  = useState(null);
    const [form,    setForm]    = useState({ ...empty });
    const [error,   setError]   = useState('');
    const [viewing, setViewing] = useState(null);
    const [faceData, setFaceData] = useState(null);
    const [faceDataLoading, setFaceDataLoading] = useState(false);
    const [deletingFace, setDeletingFace] = useState(false);

    // ----- avatar (thêm/sửa) -----
    const [avatarFile, setAvatarFile] = useState(null);
    const [avatarPreview, setAvatarPreview] = useState(null);
    const [uploadingAvatar, setUploadingAvatar] = useState(false);

    // Load danh sách lớp 1 lần
    useEffect(() => {
        api.get('/classes', { params:{ page:0, size:999 } })
            .then(r => setClasses(r.data.content ?? []))
            .catch(() => setClasses([]));
    }, []);

    // Reset page khi filter thay đổi
    useEffect(() => { setPage(0); }, [search, classId, trainedFilter]);

    // Fetch data — dùng useCallback để có thể gọi lại sau CRUD
    const loadData = useCallback((p = 0) => {
        let cancelled = false;
        setLoading(true);
        const trainedParam = trainedFilter === '' ? undefined : trainedFilter === 'true';
        api.get('/subjects', { params:{ search, classId: classId||undefined, trained: trainedParam, page: p, size: PAGE_SIZE } })
            .then(res => {
                if (cancelled) return;
                setItems(res.data.content       ?? []);
                setPages(res.data.totalPages    ?? 0);
                setTotal(res.data.totalElements ?? 0);
            })
            .catch(() => { if (!cancelled) setItems([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [search, classId, trainedFilter]);

    useEffect(() => { loadData(page); }, [search, classId, trainedFilter, page, loadData]);

    const refresh = () => loadData(page);

    // Modal handlers
    const openAdd  = () => {
        setForm({ ...empty }); setEditId(null); setError('');
        setAvatarFile(null); setAvatarPreview(null);
        setModal(true);
    };
    const loadFaceData = async (subjectId) => {
        setFaceDataLoading(true);
        try {
            const res = await api.get(`/admin/subjects/${subjectId}/face-data`);
            setFaceData(res.data);
        } catch (e) {
            setFaceData(null);
            toast.error(e.response?.data?.message || 'Không tải được dữ liệu khuôn mặt!');
        } finally {
            setFaceDataLoading(false);
        }
    };

    const openEdit = (s) => {
        setForm({
            fullName:    s.fullName    || '',
            studentCode: s.studentCode || '',
            dateOfBirth: s.dateOfBirth || '',
            phone:       s.phone       || '',
            email:       s.email       || '',
            address:     s.address     || '',
            notes:       s.notes       || '',
            linkedUsername: s.linkedUsername || '',
        });
        setEditId(s.id); setError('');
        setAvatarFile(null);
        setAvatarPreview(avatarSrc(s.avatarUrl));
        setModal(true);
        setFaceData(null);
        loadFaceData(s.id);
    };
    const close = () => {
        setModal(false); setError('');
        setAvatarFile(null); setAvatarPreview(null);
        setFaceData(null);
    };

    const deleteFaceData = async () => {
        const subject = items.find(item => item.id === editId) || { fullName: form.fullName };
        const ok = await confirm({
            title: 'Xóa dữ liệu khuôn mặt?',
            message: `Toàn bộ ảnh khuôn mặt và dữ liệu đã train của ${subject.fullName} sẽ bị xóa. Tài khoản, thông tin cá nhân và lịch sử điểm danh vẫn được giữ nguyên. Người dùng phải quét lại khuôn mặt nếu muốn tiếp tục điểm danh.`,
            confirmText: 'Xóa dữ liệu khuôn mặt',
            variant: 'danger',
        });
        if (!ok) return;
        setDeletingFace(true);
        try {
            await api.delete(`/admin/subjects/${editId}/face-data`);
            toast.success('Đã xóa dữ liệu khuôn mặt.');
            await loadFaceData(editId);
            refresh();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Không thể xóa dữ liệu khuôn mặt. Vui lòng thử lại.');
        } finally {
            setDeletingFace(false);
        }
    };

    const handleAvatarPick = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setAvatarFile(file);
        setAvatarPreview(URL.createObjectURL(file));
    };

    const submit = async () => {
        const err = validate(form);
        if (err) { setError(err); return; }
        try {
            const payload = { ...form, linkedUsername: form.linkedUsername?.trim() || null };
            let subjectId = editId;

            if (editId) {
                await api.put(`/subjects/${editId}`, payload);
            } else {
                const res = await api.post('/subjects', payload);
                subjectId = res.data.id;
            }

            // upload avatar riêng nếu người dùng có chọn ảnh
            if (avatarFile && subjectId) {
                setUploadingAvatar(true);
                const fd = new FormData();
                fd.append('file', avatarFile);
                try {
                    await api.post(`/subjects/${subjectId}/avatar`, fd, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                    });
                } catch (e) {
                    toast.error(e.response?.data?.message || 'Lưu thông tin OK nhưng upload ảnh thất bại!');
                } finally {
                    setUploadingAvatar(false);
                }
            }

            toast.success(editId ? 'Cập nhật sinh viên thành công!' : 'Thêm sinh viên thành công!');
            close();
            refresh();
        } catch (e) {
            const msg = e.response?.data?.message || 'Lỗi không xác định';
            setError(msg); toast.error(msg);
        }
    };

 const remove = async (s) => {
    const ok = await confirm({
        title: 'Xóa sinh viên',
        message: `Xóa sinh viên "${s.fullName}"? Không thể hoàn tác!`,
        confirmText: 'Xóa',
        variant: 'danger',
    });
    if (!ok) return;

    try {
        const res = await api.delete(`/subjects/${s.id}`);
        toast.success(res.data?.message || `Đã xóa sinh viên ${s.fullName}`);
        const newTotal = total - 1;
        const maxPage  = Math.max(0, Math.ceil(newTotal / PAGE_SIZE) - 1);
        const nextPage = Math.min(page, maxPage);
        if (nextPage !== page) setPage(nextPage);
        else refresh();
    } catch (e) {
        toast.error(e.response?.data?.message || 'Xóa thất bại!');
    }
};

    const set = (k, v) => setForm(p => ({ ...p, [k]: v }));

    const fmt = (dt) => {
    if (!dt) return '—';
    const d = new Date(dt + (dt.includes('T') ? '' : 'T00:00:00'));
    return d.toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric' });
};
    const fmtDT = (dt) => dt ? new Date(dt).toLocaleString('vi-VN')    : '—';

    return (
        <div className="admin-page">

            {/* Header */}
            <div className="admin-page__header">
                <div>
                    <h2 className="admin-page__title">Quản lý Sinh viên</h2>
                    <p className="admin-page__sub">Tổng cộng {total} sinh viên trong hệ thống</p>
                </div>
            </div>

            {/* Toolbar */}
            <div className="ap-toolbar">
                <div className="ap-toolbar__left">
                    <input className="ap-input ap-toolbar__search"
                        placeholder="Tìm tên, mã SV, SĐT, email..."
                        value={search} onChange={e => setSearch(e.target.value)} />
                    <select className="ap-input ap-toolbar__filter"
                        value={classId} onChange={e => setClassId(e.target.value)}>
                        <option value="">Tất cả lớp</option>
                        {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <select className="ap-input ap-toolbar__filter"
                        value={trainedFilter} onChange={e => setTrainedFilter(e.target.value)}>
                        <option value="">Tất cả khuôn mặt</option>
                        <option value="true">Đã có khuôn mặt</option>
                        <option value="false">Chưa có khuôn mặt</option>
                    </select>
                    <button className="ap-btn ap-btn--green" onClick={openAdd}>+ Thêm sinh viên</button>
                </div>
            </div>

            {/* Table */}
            <div className="ap-table-wrap">
                <table className="ap-table" style={{ minWidth: 950 }}>
                    <thead>
                        <tr>
                            <th style={{ width:56 }}>Ảnh</th>
                            <th style={{ width:100 }}>Mã SV</th>
                            <th style={{ width:220 }}>Họ tên</th>
                            <th style={{ width:120 }}>Lớp</th>
                            <th style={{ width:115 }}>Ngày sinh</th>
                            <th style={{ width:135 }}>SĐT</th>
                            <th>Email</th>
                            <th style={{ width:210 }}>Trạng thái</th>
                            <th style={{ width:130 }}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && (
                            <tr><td colSpan={9} className="ap-empty">Đang tải...</td></tr>
                        )}
                        {!loading && items.map((s, i) => (
                            <tr key={s.id} className={i%2===0 ? '' : 'alt'}>
                                <td><AvatarBox url={s.avatarUrl} name={s.fullName} size={36} radius="8px" /></td>
                                <td>
                                    <strong style={{ color:'#1565c0' }}>{s.studentCode || '—'}</strong>
                                </td>
                                <td style={{ fontWeight:600, color:'#0d1b2a' }}>
                                    {s.fullName}
                                </td>
                                <td>
                                    {s.activeClasses?.length
                                        ? <div style={{display:'flex',flexWrap:'wrap',gap:4}}>{s.activeClasses.map(c => <span key={c.id || c.classId} className="ap-badge blue">{c.code || c.classCode}</span>)}</div>
                                        : <span style={{ color:'#bbb' }}>—</span>}
                                </td>
                                <td style={{ color:'#4a5568' }}>{fmt(s.dateOfBirth)}</td>
                                <td style={{ color:'#4a5568' }}>{s.phone || '—'}</td>
                                <td style={{ color:'#4a5568', fontSize:13 }}>{s.email || '—'}</td>
                                <td>
                                    <span className={`ap-badge ${s.isTrained ? 'green':'orange'}`}>
                                        {s.isTrained ? 'Đã có dữ liệu khuôn mặt' : 'Chưa có dữ liệu khuôn mặt'}
                                    </span>
                                </td>
                                <td>
                                    <div className="ap-actions">
                                        <button className="ap-btn ap-btn--sm"
                                            style={{ background:'#f0f7ff', color:'#1565c0', border:'1px solid #bbdefb' }}
                                            onClick={() => setViewing(s)} title="Xem chi tiết"><IconEye /></button>
                                        <button className="ap-btn ap-btn--blue ap-btn--sm"
                                            onClick={() => openEdit(s)} title="Sửa"><IconEdit /></button>
                                        <button className="ap-btn ap-btn--red ap-btn--sm"
                                            onClick={() => remove(s)} title="Xóa"><IconTrash /></button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {!loading && items.length === 0 && (
                            <tr><td colSpan={9} className="ap-empty">
                                {search || classId || trainedFilter
                                    ? 'Không tìm thấy kết quả phù hợp'
                                    : 'Chưa có sinh viên nào trong các lớp của bạn. Hãy tạo lớp học và chia sẻ mã tham gia (hoặc thêm sinh viên vào lớp).'}
                            </td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <Pager current={page} total={pages} onChange={setPage} />

            {/* Modal thêm/sửa */}
            {modal && (
                <Modal title={editId ? 'Chỉnh sửa sinh viên' : 'Thêm sinh viên mới'} onClose={close} wide>
                    {error && <div className="ap-error">{error}</div>}

                    {/* ---- avatar picker ---- */}
                <div className="ap-avatar-picker ap-span2">
    <div className="ap-avatar-preview">
        {avatarPreview
            ? <img src={avatarPreview} alt="preview" />
            : (
                <>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c0-4 4-6 8-6s8 2 8 6" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                    <span>Chưa có ảnh</span>
                </>
            )}
    </div>
    <div className="ap-avatar-info">
        <label className="ap-label">
            Ảnh đại diện <span className="ap-avatar-optional">(không bắt buộc)</span>
        </label>
        <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleAvatarPick}
            className="ap-avatar-input"
        />
        <div className="ap-avatar-hint">JPG/PNG/WEBP, tối đa 5MB</div>
    </div>
</div>

                    <div className="ap-form-grid">
                        <div className="ap-form-field">
                            <label className="ap-label">Họ tên *</label>
                            <input className="ap-input" placeholder="Nguyễn Văn A"
                                value={form.fullName} onChange={e => set('fullName', e.target.value)}/>
                        </div>
                        <div className="ap-form-field">
                            <label className="ap-label">Mã sinh viên (8 chữ số) *</label>
                            <input className="ap-input" placeholder="VD: 22662381" maxLength={8} inputMode="numeric"
                                value={form.studentCode} onChange={e => set('studentCode', e.target.value)}/>
                        </div>
                        <div className="ap-form-field">
                            <label className="ap-label">Ngày sinh</label>
                            <input type="date" className="ap-input"
                                value={form.dateOfBirth} onChange={e => set('dateOfBirth', e.target.value)}/>
                        </div>
                        <div className="ap-form-field">
                            <label className="ap-label">Số điện thoại</label>
                            <input className="ap-input" placeholder="0987654321"
                                value={form.phone} onChange={e => set('phone', e.target.value)}/>
                        </div>
                        <div className="ap-form-field">
                            <label className="ap-label">Email</label>
                            <input className="ap-input" placeholder="example@email.com"
                                value={form.email} onChange={e => set('email', e.target.value)}/>
                        </div>
                        {editId && (
                            <div className="ap-form-field">
                                <label className="ap-label">Tên đăng nhập liên kết</label>
                                <input className="ap-input" placeholder="VD: Hoang2266"
                                    value={form.linkedUsername} onChange={e => set('linkedUsername', e.target.value)}/>
                            </div>
                        )}
                        <div className="ap-form-field ap-span2">
                            <label className="ap-label">Địa chỉ</label>
                            <input className="ap-input" placeholder="Số nhà, đường, quận, tỉnh..."
                                value={form.address} onChange={e => set('address', e.target.value)}/>
                        </div>
                        <div className="ap-form-field ap-span2">
                            <label className="ap-label">Ghi chú</label>
                            <input className="ap-input" placeholder="Ghi chú thêm nếu có..."
                                value={form.notes} onChange={e => set('notes', e.target.value)}/>
                        </div>
                        {editId && (
                            <FaceDataSection
                                subject={{ id: editId, fullName: form.fullName }}
                                faceData={faceData}
                                loading={faceDataLoading}
                                deleting={deletingFace}
                                onDelete={deleteFaceData}
                            />
                        )}
                    </div>
                    <div className="ap-modal-footer">
                        <button className="ap-btn" onClick={close} disabled={uploadingAvatar}>Hủy</button>
                        <button className="ap-btn ap-btn--blue" onClick={submit} disabled={uploadingAvatar}>
                            {uploadingAvatar ? 'Đang lưu ảnh...' : (editId ? 'Lưu thay đổi' : 'Thêm mới')}
                        </button>
                    </div>
                </Modal>
            )}

            {/* Modal xem chi tiết */}
            {viewing && (
                <Modal title="Chi tiết sinh viên" onClose={() => setViewing(null)} wide>
                    <div className="ap-detail-grid">
                        <div style={{ display:'flex', alignItems:'center', gap:16, marginBottom:16, paddingBottom:16, borderBottom:'1px solid #f0f4f8' }}>
                            
                            <div className="ap-detail-avatar-box">
    {viewing.avatarUrl
        ? <img src={avatarSrc(viewing.avatarUrl)} alt={viewing.fullName} />
        : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c0-4 4-6 8-6s8 2 8 6" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
        )}
</div>

                            <div>
                                <h2 className="ap-detail-name">{viewing.fullName}</h2>
                                <span className={`ap-badge ${viewing.isTrained?'green':'orange'}`} style={{ fontSize:12 }}>
                                    {viewing.isTrained ? 'Đã có dữ liệu khuôn mặt' : 'Chưa có dữ liệu khuôn mặt'}
                                </span>
                            </div>
                        </div>
                        {[
                            { label:'Mã sinh viên',   value: viewing.studentCode },
                            { label:'Lớp đang tham gia', value: viewing.activeClasses?.map(c => `${c.code || c.classCode} - ${c.name || c.className}`).join(', ') },
                            { label:'Ngày sinh',      value: fmt(viewing.dateOfBirth) },
                            { label:'Số điện thoại',  value: viewing.phone },
                            { label:'Email',          value: viewing.email },
                            { label:'Địa chỉ',        value: viewing.address },
                            { label:'Ghi chú',        value: viewing.notes },
                            { label:'Tài khoản liên kết', value: viewing.linkedUsername ? `@${viewing.linkedUsername}` : null },
                            { label:'Ngày tạo',       value: fmtDT(viewing.createdAt) },
                            { label:'Cập nhật lần cuối', value: fmtDT(viewing.updatedAt) },
                        ].map(f => (
                            <div key={f.label} className="ap-detail-row">
                                <span className="ap-detail-label">{f.label}</span>
                                <span className="ap-detail-value">{f.value || '—'}</span>
                            </div>
                        ))}
                    </div>
                    <div className="ap-modal-footer">
                        <button className="ap-btn" onClick={() => setViewing(null)}>Đóng</button>
                        <button className="ap-btn ap-btn--blue" onClick={() => { setViewing(null); openEdit(viewing); }}>
                            Chỉnh sửa
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
}
