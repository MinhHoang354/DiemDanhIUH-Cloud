import { useState, useEffect } from 'react';
import api from '../../api/axios';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/ConfirmDialog';
import './AdminPage.css';
import './UserPage.css';
import { IconLock, IconUnlock, IconTrash } from '../../components/ActionIcons';

const PAGE_SIZE = 6;

const Btn = ({ variant='default', size='md', onClick, title, children }) => {
    const vs = { default:{background:'#eee',color:'#333',border:'1.5px solid transparent'}, blue:{background:'#1565c0',color:'#fff',border:'1.5px solid #1565c0'}, green:{background:'#2e7d32',color:'#fff',border:'1.5px solid #2e7d32'}, red:{background:'#c62828',color:'#fff',border:'1.5px solid #c62828'}, orange:{background:'#e65100',color:'#fff',border:'1.5px solid #e65100'} };
    const ss = { md:{padding:'8px 16px',fontSize:14}, sm:{padding:'5px 9px',fontSize:12} };
    return <button onClick={onClick} title={title} style={{ display:'inline-flex',alignItems:'center',gap:5,borderRadius:7,fontFamily:'inherit',fontWeight:600,cursor:'pointer',transition:'all 0.18s',...vs[variant],...ss[size] }}>{children}</button>;
};

const Badge = ({ type, children }) => {
    const cs = { green:{bg:'#e8f5e9',c:'#2e7d32'}, orange:{bg:'#fff3e0',c:'#e65100'}, blue:{bg:'#e3f2fd',c:'#1565c0'}, red:{bg:'#ffebee',c:'#c62828'}, purple:{bg:'#f3e5f5',c:'#6a1b9a'} };
    const s = cs[type]||cs.blue;
    return <span style={{ display:'inline-flex',alignItems:'center',padding:'3px 10px',borderRadius:20,fontSize:12,fontWeight:600,whiteSpace:'nowrap',background:s.bg,color:s.c }}>{children}</span>;
};

function Pager({ current, total, onChange }) {
    if (total <= 1) return null;
    return (
        <div className="up-pager">
            <button className="up-pager__btn" disabled={current===0} onClick={() => onChange(current-1)}>‹</button>
            {Array.from({ length: total }, (_, i) => (
                <button key={i} className={`up-pager__btn ${i===current?'active':''}`} onClick={() => onChange(i)}>{i+1}</button>
            ))}
            <button className="up-pager__btn" disabled={current===total-1} onClick={() => onChange(current+1)}>›</button>
        </div>
    );
}

export default function UsersPage() {
    const toast = useToast();
    const confirm = useConfirm();

    const [items,   setItems]   = useState([]);
    const [total,   setTotal]   = useState(0);
    const [pages,   setPages]   = useState(0);
    const [page,    setPage]    = useState(0);
    const [search,  setSearch]  = useState('');
    const [loading, setLoading] = useState(false);
    const [trigger, setTrigger] = useState(0);
    const [resetUser, setResetUser] = useState(null);
    const [resetForm, setResetForm] = useState({ newPassword:'', confirmPassword:'' });
    const [resetError, setResetError] = useState('');
    const [resetSaving, setResetSaving] = useState(false);

    const refresh = () => setTrigger(v => v + 1);

    useEffect(() => { setPage(0); }, [search]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api.get('/users', { params:{ search, page, size: PAGE_SIZE } })
            .then(res => {
                if (cancelled) return;
                setItems(res.data.content       ?? []);
                setPages(res.data.totalPages    ?? 0);
                setTotal(res.data.totalElements ?? 0);
            })
            .catch(() => { if (!cancelled) setItems([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [search, page, trigger]);

    const toggleLock = async (u) => {
        const action = u.isLocked ? 'unlock' : 'lock';
        const label  = u.isLocked ? 'Mở khóa' : 'Khóa';

        const ok = await confirm({
            title: `${label} tài khoản`,
            message: `${label} tài khoản "${u.username}"?`,
            confirmText: label,
            variant: u.isLocked ? 'default' : 'danger',
        });
        if (!ok) return;

        try {
            await api.put(`/users/${u.id}/${action}`);
            toast.success(`${label} tài khoản "${u.username}" thành công!`);
            refresh();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Thao tác thất bại!');
        }
    };

    const remove = async (u) => {
        const ok = await confirm({
            title: 'Xóa tài khoản',
            message: `Xóa tài khoản "${u.username}"? Không thể hoàn tác!`,
            confirmText: 'Xóa',
            variant: 'danger',
        });
        if (!ok) return;

        try {
            const res = await api.delete(`/users/${u.id}`);
            toast.success(res.data?.message || `Đã xóa tài khoản "${u.username}"`);
            const newTotal = total - 1;
            const maxPage  = Math.max(0, Math.ceil(newTotal / PAGE_SIZE) - 1);
            const next     = Math.min(page, maxPage);
            if (next !== page) setPage(next); else refresh();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Xóa thất bại!');
        }
    };

    const submitResetPassword = async () => {
        setResetError('');
        if (!resetForm.newPassword) { setResetError('Vui lòng nhập mật khẩu mới.'); return; }
        if (resetForm.newPassword !== resetForm.confirmPassword) { setResetError('Mật khẩu xác nhận không khớp.'); return; }
        setResetSaving(true);
        try {
            await api.put(`/users/${resetUser.id}/reset-password`, resetForm);
            toast.success(`Đã đặt lại mật khẩu cho "${resetUser.username}". Phiên đăng nhập cũ đã mất hiệu lực.`);
            setResetUser(null);
            setResetForm({ newPassword:'', confirmPassword:'' });
        } catch (e) {
            setResetError(e.response?.data?.message || 'Đặt lại mật khẩu thất bại.');
        } finally { setResetSaving(false); }
    };

    const fmt = (dt) => {
        if (!dt) return '—';
        const d = new Date(dt + (dt.includes('T') ? '' : 'T00:00:00'));
        return d.toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric' });
    };

    return (
        <div className="up-page">
            <div className="up-header">
                <div>
                    <h2 className="up-title">Quản lý Người dùng</h2>
                    <p className="up-sub">Tổng cộng {total} tài khoản trong hệ thống</p>
                </div>
            </div>

            <div className="up-toolbar">
                <div className="up-toolbar__left">
                    <input className="up-input up-search" placeholder="Tìm username, họ tên, email..."
                        value={search} onChange={e => setSearch(e.target.value)}
                        style={{ padding:'9px 14px', borderRadius:8, border:'1.5px solid #dde3ed', fontFamily:'inherit', fontSize:14, outline:'none', transition:'border-color 0.2s', boxSizing:'border-box', width:'100%', maxWidth:320 }}
                    />
                </div>
            </div>

            <div className="up-table-wrap">
                <table className="up-table">
                    <colgroup>
                        <col className="up-col-user"   />
                        <col className="up-col-name"   />
                        <col className="up-col-email"  />
                        <col className="up-col-role"   />
                        <col className="up-col-status" />
                        <col className="up-col-date"   />
                        <col className="up-col-act"    />
                    </colgroup>
                    <thead>
                        <tr>
                            <th>Username</th>
                            <th>Họ tên</th>
                            <th>Email</th>
                            <th>Vai trò</th>
                            <th>Trạng thái</th>
                            <th>Ngày tạo</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && <tr><td colSpan={7} className="up-empty">Đang tải...</td></tr>}
                        {!loading && items.map((u) => (
                            <tr key={u.id}>
                                <td>
                                    <div className="up-user-cell">
                                        {u.role === 'ADMIN' ? null : (
                                            <div style={{ width:30, height:30, borderRadius:'50%', background:'linear-gradient(135deg,#1565c0,#29b6f6)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:800, color:'#fff', flexShrink:0 }}>
                                                {u.username?.slice(0,2).toUpperCase()}
                                            </div>
                                        )}
                                        <strong className="up-user-cell__text" title={u.username || ''}>{u.username}</strong>
                                    </div>
                                </td>
                                <td style={{ color:'#4a5568' }}>
                                    <div className="up-cell-ellipsis" title={u.fullName || ''}>
                                        {u.fullName || <span className="up-muted">—</span>}
                                    </div>
                                </td>
                                <td style={{ color:'#4a5568', fontSize:13 }}>
                                    <div className="up-cell-ellipsis" title={u.email || ''}>
                                        {u.email || <span className="up-muted">—</span>}
                                    </div>
                                </td>
                                <td>
                                    <Badge type={u.role==='ADMIN' ? 'purple':'blue'}>
                                        {u.role==='ADMIN' ? 'Admin' : 'User'}
                                    </Badge>
                                </td>
                                <td>
                                    <Badge type={u.isLocked ? 'red':'green'}>
                                        {u.isLocked ? 'Đã khóa' : 'Hoạt động'}
                                    </Badge>
                                </td>
                                <td style={{ color:'#8a9bb0', fontSize:13 }}>{fmt(u.createdAt)}</td>
                                <td className="up-actions-cell">
                                    {u.role !== 'ADMIN' ? (
                                        <div className="up-actions">
                                            <Btn
                                                variant={u.isLocked ? 'green':'orange'}
                                                size="sm"
                                                onClick={() => toggleLock(u)}
                                                title={u.isLocked ? 'Mở khóa':'Khóa'}>
                                                {u.isLocked ? <IconUnlock /> : <IconLock />}
                                            </Btn>
                                            <Btn variant="blue" size="sm" onClick={() => { setResetUser(u); setResetForm({newPassword:'',confirmPassword:''}); setResetError(''); }} title="Đặt lại mật khẩu">Mật khẩu</Btn>
                                            <Btn variant="red" size="sm" onClick={() => remove(u)} title="Xóa"><IconTrash /></Btn>
                                        </div>
                                    ) : (
                                        <span className="up-muted" style={{ fontSize:12 }}>—</span>
                                    )}
                                </td>
                            </tr>
                        ))}
                        {!loading && items.length === 0 && (
                            <tr><td colSpan={7} className="up-empty">
                                {search ? 'Không tìm thấy kết quả' : 'Chưa có người dùng nào'}
                            </td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <Pager current={page} total={pages} onChange={setPage} />

            {resetUser && (
                <div className="up-reset-overlay">
                    <div className="up-reset-modal">
                        <h3>Đặt lại mật khẩu</h3>
                        <p>Tài khoản: <strong>{resetUser.username}</strong></p>
                        <label>Mật khẩu mới<input type="password" value={resetForm.newPassword} onChange={e => setResetForm(f => ({...f,newPassword:e.target.value}))}/></label>
                        <label>Xác nhận mật khẩu<input type="password" value={resetForm.confirmPassword} onChange={e => setResetForm(f => ({...f,confirmPassword:e.target.value}))}/></label>
                        {resetError && <div className="up-reset-error">{resetError}</div>}
                        <div className="up-reset-actions">
                            <button onClick={() => setResetUser(null)} disabled={resetSaving}>Hủy</button>
                            <button className="primary" onClick={submitResetPassword} disabled={resetSaving}>{resetSaving ? 'Đang lưu...' : 'Đặt lại mật khẩu'}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}