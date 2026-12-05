import { useState, useEffect } from 'react';
import api from '../../api/axios';
import { useToast } from '../../components/Toast';
import './AdminPage.css';
import './NotificationsPage.css';
import { useConfirm } from '../../components/ConfirmDialog';
import { IconEye, IconTrash } from '../../components/ActionIcons';
import { isRootAdmin } from '../../utils/authSession';

const PAGE_SIZE = 8;

const Btn = ({ variant='default', size='md', onClick, title, children, disabled, type='button' }) => {
    const vs = { default:{background:'#eee',color:'#333',border:'1.5px solid transparent'}, blue:{background:'#1565c0',color:'#fff',border:'1.5px solid #1565c0'}, green:{background:'#2e7d32',color:'#fff',border:'1.5px solid #2e7d32'}, red:{background:'#c62828',color:'#fff',border:'1.5px solid #c62828'}, orange:{background:'#e65100',color:'#fff',border:'1.5px solid #e65100'}, purple:{background:'#6a1b9a',color:'#fff',border:'1.5px solid #6a1b9a'}, teal:{background:'#00695c',color:'#fff',border:'1.5px solid #00695c'} };
    const ss = { md:{padding:'8px 16px',fontSize:14}, sm:{padding:'5px 9px',fontSize:12} };
    return (
        <button
            type={type}
            onClick={onClick}
            title={title}
            disabled={disabled}
            style={{
                display:'inline-flex',alignItems:'center',gap:5,borderRadius:7,fontFamily:'inherit',fontWeight:600,
                cursor: disabled ? 'not-allowed' : 'pointer', transition:'all 0.18s', opacity: disabled ? 0.6 : 1,
                ...vs[variant],...ss[size]
            }}
        >{children}</button>
    );
};

const Badge = ({ type, children }) => {
    const cs = { green:{bg:'#e8f5e9',c:'#2e7d32'}, orange:{bg:'#fff3e0',c:'#e65100'}, blue:{bg:'#e3f2fd',c:'#1565c0'}, red:{bg:'#ffebee',c:'#c62828'}, purple:{bg:'#f3e5f5',c:'#6a1b9a'}, gray:{bg:'#eceff1',c:'#546e7a'} };
    const s = cs[type] || cs.blue;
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

function Toggle({ checked, onChange, disabled }) {
    return (
        <label className="noti-toggle" style={{ opacity: disabled ? 0.6 : 1, cursor: disabled ? 'not-allowed' : 'pointer' }}>
            <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
            <span className="noti-toggle__slider" />
        </label>
    );
}

const TYPE_MAP = {
    INFO: { label: 'Thông tin', type: 'blue' },
    SUCCESS: { label: 'Thành công', type: 'green' },
    WARNING: { label: 'Cảnh báo', type: 'orange' },
    ERROR: { label: 'Lỗi', type: 'red' }
};

const TARGET_MAP = {
    SINGLE_USER: { label: 'Một sinh viên', type: 'orange' },
    CLASS: { label: 'Một lớp học', type: 'blue' },
    WARNED_STUDENTS: { label: 'SV bị cảnh báo', type: 'red' },
    ALL: { label: 'Tất cả', type: 'purple' },
    ADMINS: { label: 'Quản trị viên', type: 'green' }
};

const getTypeBadge = (type) => {
    const t = TYPE_MAP[type] || TYPE_MAP.INFO;
    return <Badge type={t.type}>{t.label}</Badge>;
};

const getTargetBadge = (target) => {
    const t = TARGET_MAP[target] || TARGET_MAP.ALL;
    return <Badge type={t.type}>{t.label}</Badge>;
};

const fmtDate = (dt) => {
    if (!dt) return '—';
    const d = new Date(dt);
    return d.toLocaleString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
};

// ============ Ô tìm kiếm chọn Sinh viên / Lớp học (dùng chung) ============
// kind: 'student' | 'class'
function EntitySearchSelect({ kind, selectedLabel, onSelect, onClear, placeholder }) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);

    useEffect(() => {
        if (!query.trim()) { setResults([]); return; }
        setLoading(true);
        const timer = setTimeout(() => {
            const url = kind === 'student' ? '/subjects' : '/classes';
            api.get(url, { params: { search: query.trim(), page: 0, size: 6 } })
                .then(res => setResults(res.data?.content ?? []))
                .catch(() => setResults([]))
                .finally(() => setLoading(false));
        }, 350);
        return () => clearTimeout(timer);
    }, [query, kind]);

    if (selectedLabel) {
        return (
            <div className="entity-selected" style={{
                display:'flex', alignItems:'center', justifyContent:'space-between', gap:8,
                padding:'9px 12px', borderRadius:8, border:'1.5px solid #dde3ed', background:'#f5f8ff'
            }}>
                <span style={{ fontSize:14, color:'#0d1b2a', fontWeight:600 }}>{selectedLabel}</span>
                <button type="button" onClick={onClear} style={{
                    border:'none', background:'transparent', color:'#1565c0', fontWeight:600,
                    fontSize:13, cursor:'pointer', flexShrink:0
                }}>Đổi</button>
            </div>
        );
    }

    return (
        <div className="entity-search" style={{ position:'relative' }}>
            <input
                type="text"
                placeholder={placeholder}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                style={{ padding:'9px 12px', borderRadius:8, border:'1.5px solid #dde3ed', fontFamily:'inherit', fontSize:14, outline:'none', width:'100%', boxSizing:'border-box' }}
            />
            {open && query.trim() && (
                <div className="entity-search__dropdown" style={{
                    position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:20,
                    background:'#fff', border:'1.5px solid #dde3ed', borderRadius:8,
                    boxShadow:'0 6px 18px rgba(0,0,0,0.12)', maxHeight:220, overflowY:'auto'
                }}>
                    {loading && (
                        <div style={{ padding:'10px 12px', fontSize:13, color:'#8a9bb0' }}>Đang tìm...</div>
                    )}
                    {!loading && results.length === 0 && (
                        <div style={{ padding:'10px 12px', fontSize:13, color:'#8a9bb0' }}>Không tìm thấy kết quả</div>
                    )}
                    {!loading && results.map(item => (
                        <div
                            key={item.id}
                            onMouseDown={() => onSelect(item)}
                            style={{ padding:'9px 12px', cursor:'pointer', fontSize:13.5, borderBottom:'1px solid #f0f2f5' }}
                            onMouseEnter={(e) => e.currentTarget.style.background = '#f5f8ff'}
                            onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                        >
                            {kind === 'student' ? (
                                <>
                                    <strong style={{ color:'#0d1b2a' }}>{item.fullName}</strong>
                                    <span style={{ color:'#8a9bb0' }}> · {item.studentCode}{item.classRoomName ? ` · ${item.classRoomName}` : ''}</span>
                                </>
                            ) : (
                                <>
                                    <strong style={{ color:'#0d1b2a' }}>{item.name}</strong>
                                    <span style={{ color:'#8a9bb0' }}> · {item.code}</span>
                                </>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ============ Modal: Tạo thông báo ============
function CreateNotificationModal({ isOpen, onClose, onSuccess, toast }) {
    const rootAdmin = isRootAdmin();
    const emptyForm = {
        title: '', content: '', type: 'INFO', target: 'CLASS',
        userId: '', studentLabel: '',
        classRoomId: '', classLabel: ''
    };
    const [formData, setFormData] = useState(emptyForm);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (isOpen) setFormData(emptyForm);
    }, [isOpen]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!formData.title.trim() || !formData.content.trim()) {
            toast.error('Vui lòng nhập đầy đủ tiêu đề và nội dung');
            return;
        }

        if (formData.target === 'SINGLE_USER' && !formData.userId) {
            toast.error('Vui lòng chọn sinh viên nhận thông báo');
            return;
        }
        if (formData.target === 'CLASS' && !formData.classRoomId) {
            toast.error('Vui lòng chọn lớp học nhận thông báo');
            return;
        }

        const payload = {
            title: formData.title.trim(),
            content: formData.content.trim(),
            type: formData.type,
            target: formData.target
        };

        if (formData.target === 'SINGLE_USER') {
            payload.userId = parseInt(formData.userId, 10);
        }
        if (formData.target === 'CLASS') {
            payload.classRoomId = parseInt(formData.classRoomId, 10);
        }

        setSubmitting(true);
        try {
            await api.post('/admin/notifications', payload);
            toast.success('Gửi thông báo thành công!');
            onSuccess();
            onClose();
            setFormData(emptyForm);
        } catch (error) {
            toast.error(error.response?.data?.message || 'Gửi thông báo thất bại');
        } finally {
            setSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-container" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Tạo thông báo mới</h3>
                    <button className="modal-close" onClick={onClose}>×</button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className="modal-body">
                        <div className="form-group">
                            <label>Tiêu đề <span className="required">*</span></label>
                            <input
                                type="text"
                                placeholder="Nhập tiêu đề thông báo"
                                value={formData.title}
                                onChange={(e) => setFormData({...formData, title: e.target.value})}
                                maxLength="100"
                                autoFocus
                            />
                        </div>
                        <div className="form-group">
                            <label>Nội dung <span className="required">*</span></label>
                            <textarea
                                placeholder="Nhập nội dung thông báo..."
                                rows="5"
                                value={formData.content}
                                onChange={(e) => setFormData({...formData, content: e.target.value})}
                                maxLength="500"
                            />
                        </div>
                        <div className="form-row">
                            <div className="form-group">
                                <label>Loại thông báo</label>
                                <select value={formData.type} onChange={(e) => setFormData({...formData, type: e.target.value})}>
                                    <option value="INFO">Thông tin</option>
                                    <option value="SUCCESS">Thành công</option>
                                    <option value="WARNING">Cảnh báo</option>
                                    <option value="ERROR">Lỗi</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label>Đối tượng nhận</label>
                                <select
                                    value={formData.target}
                                    onChange={(e) => setFormData({
                                        ...formData, target: e.target.value,
                                        userId: '', studentLabel: '', classRoomId: '', classLabel: ''
                                    })}
                                >
                                    <option value="SINGLE_USER">Một sinh viên</option>
                                    <option value="CLASS">Một lớp học</option>
                                    <option value="WARNED_STUDENTS">SV bị cảnh báo</option>
                                    <option value="ALL">{rootAdmin ? 'Tất cả người dùng' : 'Tất cả sinh viên lớp tôi'}</option>
                                    {rootAdmin && <option value="ADMINS">Quản trị viên</option>}
                                </select>
                            </div>
                        </div>

                        {formData.target === 'SINGLE_USER' && (
                            <div className="form-group">
                                <label>Sinh viên nhận <span className="required">*</span></label>
                                <EntitySearchSelect
                                    kind="student"
                                    placeholder="Tìm theo tên hoặc mã sinh viên..."
                                    selectedLabel={formData.studentLabel}
                                    onSelect={(item) => {
                                        if (!item.linkedUserId) {
                                            toast.warning('Sinh viên này chưa có tài khoản đăng nhập nên không thể nhận thông báo trong hệ thống.');
                                            return;
                                        }
                                        setFormData({
                                            ...formData,
                                            userId: String(item.linkedUserId),
                                            studentLabel: `${item.fullName} · ${item.studentCode}${item.classRoomName ? ` · ${item.classRoomName}` : ''}`
                                        });
                                    }}
                                    onClear={() => setFormData({ ...formData, userId: '', studentLabel: '' })}
                                />
                            </div>
                        )}
                        {formData.target === 'CLASS' && (
                            <div className="form-group">
                                <label>Lớp học nhận <span className="required">*</span></label>
                                <EntitySearchSelect
                                    kind="class"
                                    placeholder="Tìm theo tên hoặc mã lớp..."
                                    selectedLabel={formData.classLabel}
                                    onSelect={(item) => setFormData({
                                        ...formData,
                                        classRoomId: String(item.id ?? ''),
                                        classLabel: `${item.name} · ${item.code}`
                                    })}
                                    onClear={() => setFormData({ ...formData, classRoomId: '', classLabel: '' })}
                                />
                            </div>
                        )}
                        {formData.target === 'WARNED_STUDENTS' && (
                            <div className="noti-hint-box">
                                Thông báo sẽ được gửi tới toàn bộ sinh viên đang nghỉ học vượt ngưỡng cảnh báo hiện tại. Bạn có thể xem danh sách này bằng nút "SV bị cảnh báo" ở trang chính.
                            </div>
                        )}
                    </div>
                    <div className="modal-footer">
                        <Btn variant="default" size="md" onClick={onClose} type="button">Hủy</Btn>
                        <Btn variant="blue" size="md" type="submit" disabled={submitting}>
                            {submitting ? 'Đang gửi...' : 'Gửi thông báo'}
                        </Btn>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ============ Modal: Xem chi tiết thông báo ============
function ViewNotificationModal({ isOpen, onClose, notification }) {
    if (!isOpen || !notification) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-container view-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Chi tiết thông báo</h3>
                    <button className="modal-close" onClick={onClose}>×</button>
                </div>
                <div className="modal-body">
                    <div className="view-badges-row">
                        {getTypeBadge(notification.type)}
                        {getTargetBadge(notification.target)}
                        <Badge type={notification.isActive ? 'green' : 'gray'}>
                            {notification.isActive ? 'Đang hoạt động' : 'Đã hết hạn'}
                        </Badge>
                    </div>

                    <div className="view-block">
                        <span className="view-label">Tiêu đề</span>
                        <div className="view-title">{notification.title}</div>
                    </div>

                    <div className="view-block">
                        <span className="view-label">Nội dung</span>
                        <div className="view-content">{notification.content}</div>
                    </div>

                    <div className="view-meta-grid">
                        <div className="view-row">
                            <span className="view-label">Ngày gửi</span>
                            <span>{fmtDate(notification.createdAt)}</span>
                        </div>
                        {notification.createdBy && (
                            <div className="view-row">
                                <span className="view-label">Người tạo</span>
                                <span>{notification.createdBy}</span>
                            </div>
                        )}
                        {notification.userId != null && (
                            <div className="view-row">
                                <span className="view-label">User ID</span>
                                <span>#{notification.userId}</span>
                            </div>
                        )}
                        {notification.classRoomId != null && (
                            <div className="view-row">
                                <span className="view-label">Lớp học ID</span>
                                <span>#{notification.classRoomId}</span>
                            </div>
                        )}
                        {notification.id != null && (
                            <div className="view-row">
                                <span className="view-label">Mã thông báo</span>
                                <span>#{notification.id}</span>
                            </div>
                        )}
                    </div>
                </div>
                <div className="modal-footer">
                    <Btn variant="default" size="md" onClick={onClose}>Đóng</Btn>
                </div>
            </div>
        </div>
    );
}

// ============ Modal: Cấu hình tự động gửi ============
function AutoConfigModal({ isOpen, onClose, toast }) {
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({ warningThreshold: 3, autoSendThreshold: 2, enabled: true, messageTemplate: '' });
    const [updatedAt, setUpdatedAt] = useState(null);

    useEffect(() => {
        if (!isOpen) return;
        setLoading(true);
        api.get('/admin/notifications/auto-config')
            .then(res => {
                const d = res.data || {};
                setForm({
                    warningThreshold: d.warningThreshold ?? 3,
                    autoSendThreshold: d.autoSendThreshold ?? 2,
                    enabled: d.enabled ?? true,
                    messageTemplate: d.messageTemplate ?? ''
                });
                setUpdatedAt(d.updatedAt ?? null);
            })
            .catch(() => toast.error('Không tải được cấu hình tự động gửi'))
            .finally(() => setLoading(false));
    }, [isOpen]);

    const handleSave = async () => {
        if (!form.warningThreshold || Number(form.warningThreshold) < 1) {
            toast.error('Ngưỡng cảnh báo phải lớn hơn 0');
            return;
        }
        if (!form.autoSendThreshold || Number(form.autoSendThreshold) < 1) {
            toast.error('Ngưỡng tự động gửi phải lớn hơn 0');
            return;
        }
        setSaving(true);
        try {
            const res = await api.put('/admin/notifications/auto-config', {
                warningThreshold: Number(form.warningThreshold),
                autoSendThreshold: Number(form.autoSendThreshold),
                enabled: form.enabled,
                messageTemplate: form.messageTemplate
            });
            setUpdatedAt(res.data?.updatedAt ?? new Date().toISOString());
            toast.success('Cập nhật cấu hình thành công!');
        } catch (error) {
            toast.error(error.response?.data?.message || 'Cập nhật cấu hình thất bại');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-container" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Cấu hình tự động gửi thông báo</h3>
                    <button className="modal-close" onClick={onClose}>×</button>
                </div>
                <div className="modal-body">
                    {loading ? (
                        <div className="up-empty">Đang tải...</div>
                    ) : (
                        <>
                            <div className="form-group config-toggle-row">
                                <label>Bật tự động gửi thông báo</label>
                                <Toggle checked={form.enabled} onChange={(v) => setForm({...form, enabled: v})} />
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label>Ngưỡng cảnh báo (số buổi nghỉ)</label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={form.warningThreshold}
                                        onChange={(e) => setForm({...form, warningThreshold: e.target.value})}
                                    />
                                </div>
                                <div className="form-group">
                                    <label>Ngưỡng tự động gửi (số buổi nghỉ)</label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={form.autoSendThreshold}
                                        onChange={(e) => setForm({...form, autoSendThreshold: e.target.value})}
                                    />
                                </div>
                            </div>
                            <div className="form-group">
                                <label>Mẫu nội dung thông báo</label>
                                <textarea
                                    rows="4"
                                    value={form.messageTemplate}
                                    onChange={(e) => setForm({...form, messageTemplate: e.target.value})}
                                    placeholder="VD: Bạn đã nghỉ học {absentCount} buổi môn {subjectName}..."
                                />
                                <div className="config-hint">
                                    Biến khả dụng: <code>{'{fullName}'}</code>, <code>{'{absentCount}'}</code>, <code>{'{subjectName}'}</code>
                                </div>
                            </div>
                            {updatedAt && (
                                <div className="config-updated">Cập nhật lần cuối: {fmtDate(updatedAt)}</div>
                            )}
                        </>
                    )}
                </div>
                <div className="modal-footer">
                    <Btn variant="default" size="md" onClick={onClose}>Hủy</Btn>
                    <Btn variant="blue" size="md" onClick={handleSave} disabled={saving || loading}>
                        {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
                    </Btn>
                </div>
            </div>
        </div>
    );
}

// ============ Modal: Danh sách sinh viên bị cảnh báo ============
function WarnedStudentsModal({ isOpen, onClose, toast, onSent }) {
    const confirm = useConfirm();
    const [loading, setLoading] = useState(false);
    const [sending, setSending] = useState(false);
    const [students, setStudents] = useState([]);

    useEffect(() => {
        if (!isOpen) return;
        setLoading(true);
        api.get('/admin/notifications/warned-students')
            .then(res => setStudents(res.data ?? []))
            .catch(() => { toast.error('Không tải được danh sách sinh viên bị cảnh báo'); setStudents([]); })
            .finally(() => setLoading(false));
    }, [isOpen]);

    const handleSendAll = async () => {
        if (students.length === 0) return;
        const ok = await confirm({
            title: 'Gửi cảnh báo',
            message: `Gửi thông báo + email cảnh báo tới ${students.length} sinh viên đang vượt ngưỡng nghỉ học?`,
            confirmText: 'Gửi',
            variant: 'default',
        });
        if (!ok) return;

        setSending(true);
        try {
            const res = await api.post('/admin/notifications/warned-students/send');
            const { notificationsSent = 0, emailsSent = 0, emailsSkipped = 0 } = res.data || {};
            toast.success(`Đã gửi ${notificationsSent} thông báo · ${emailsSent} email${emailsSkipped ? ` · ${emailsSkipped} SV thiếu/lỗi email` : ''}`);
            onSent && onSent();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Gửi cảnh báo thất bại');
        } finally {
            setSending(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-container warned-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>Sinh viên bị cảnh báo</h3>
                    <button className="modal-close" onClick={onClose}>×</button>
                </div>
                <div className="modal-body">
                    {loading ? (
                        <div className="up-empty">Đang tải...</div>
                    ) : students.length === 0 ? (
                        <div className="up-empty">Không có sinh viên nào đang bị cảnh báo</div>
                    ) : (
                        <div className="warned-table-wrap">
                            <table className="up-table warned-table">
                                <thead>
                                    <tr>
                                        <th>Mã SV</th>
                                        <th>Họ tên</th>
                                        <th>Lớp</th>
                                        <th>Môn học</th>
                                        <th>Số buổi nghỉ</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {students.map((s, i) => (
                                        <tr key={`${s.userId}-${s.subjectId}-${i}`} className="warned-row">
                                            <td>{s.studentCode}</td>
                                            <td><strong>{s.fullName}</strong></td>
                                            <td>{s.className}</td>
                                            <td>{s.subjectName ?? `#${s.subjectId}`}</td>
                                            <td><span className="warned-count">{s.absentCount}</span></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
                <div className="modal-footer">
                    <Btn variant="default" size="md" onClick={onClose}>Đóng</Btn>
                    <Btn
                        variant="orange"
                        size="md"
                        onClick={handleSendAll}
                        disabled={sending || loading || students.length === 0}
                    >
                        {sending ? 'Đang gửi...' : 'Gửi cảnh báo tới tất cả'}
                    </Btn>
                </div>
            </div>
        </div>
    );
}

export default function NotificationsPage() {
    const toast = useToast();
    const [items, setItems] = useState([]);
    const [total, setTotal] = useState(0);
    const confirm = useConfirm();
    const [pages, setPages] = useState(0);
    const [page, setPage] = useState(0);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [loading, setLoading] = useState(false);
    const [trigger, setTrigger] = useState(0);
    const [statusUpdatingId, setStatusUpdatingId] = useState(null);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [viewItem, setViewItem] = useState(null);
    const [isAutoConfigOpen, setIsAutoConfigOpen] = useState(false);
    const [isWarnedOpen, setIsWarnedOpen] = useState(false);

    const refresh = () => setTrigger(v => v + 1);

    useEffect(() => { setPage(0); }, [search, statusFilter]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api.get('/admin/notifications', { params: { search, status: statusFilter, page, size: PAGE_SIZE } })
            .then(res => {
                if (cancelled) return;
                setItems(res.data.content ?? []);
                setPages(res.data.totalPages ?? 0);
                setTotal(res.data.totalElements ?? 0);
            })
            .catch(() => { if (!cancelled) setItems([]); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [search, statusFilter, page, trigger]);

   const deleteNotification = async (noti) => {
    const ok = await confirm({
        title: 'Xóa thông báo',
        message: `Xóa thông báo "${noti.title}"? Không thể hoàn tác!`,
        confirmText: 'Xóa',
        variant: 'danger',
    });
    if (!ok) return;

    try {
        await api.delete(`/admin/notifications/${noti.id}`);
        toast.success(`Đã xóa thông báo "${noti.title}"`);
        const newTotal = total - 1;
        const maxPage = Math.max(0, Math.ceil(newTotal / PAGE_SIZE) - 1);
        const next = Math.min(page, maxPage);
        if (next !== page) setPage(next); else refresh();
    } catch (error) {
        toast.error(error.response?.data?.message || 'Xóa thất bại!');
    }
};


    const toggleStatus = async (noti) => {
        const nextStatus = !noti.isActive;
        setStatusUpdatingId(noti.id);
        try {
            await api.patch(`/admin/notifications/${noti.id}/status`, { isActive: nextStatus });
            setItems(prev => prev.map(it => it.id === noti.id ? { ...it, isActive: nextStatus } : it));
            toast.success(nextStatus ? 'Đã kích hoạt thông báo' : 'Đã chuyển sang hết hạn');
        } catch (error) {
            toast.error(error.response?.data?.message || 'Cập nhật trạng thái thất bại');
        } finally {
            setStatusUpdatingId(null);
        }
    };

    return (
        <div className="up-page noti-page">
            <div className="up-header">
                <div>
                    <h2 className="up-title">Quản lý Thông báo</h2>
                    <p className="up-sub">Tổng cộng {total} thông báo đã gửi</p>
                </div>
                <div className="noti-header-actions">
                    <Btn variant="orange" size="md" onClick={() => setIsWarnedOpen(true)}>
                        SV bị cảnh báo
                    </Btn>
                    <Btn variant="teal" size="md" onClick={() => setIsAutoConfigOpen(true)}>
                        Cấu hình tự động
                    </Btn>
                    <Btn variant="blue" size="md" onClick={() => setIsModalOpen(true)}>
                        + Tạo thông báo mới
                    </Btn>
                </div>
            </div>

            <div className="up-toolbar">
                <div className="up-toolbar__left">
                    <input
                        className="up-input up-search"
                        placeholder="Tìm theo tiêu đề hoặc nội dung..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        style={{ padding:'9px 14px', borderRadius:8, border:'1.5px solid #dde3ed', fontFamily:'inherit', fontSize:14, outline:'none', transition:'border-color 0.2s', boxSizing:'border-box', width:'100%', maxWidth:320 }}
                    />
                </div>
                <div className="up-toolbar__right">
                    <select
                        className="status-filter"
                        value={statusFilter}
                        onChange={e => setStatusFilter(e.target.value)}
                        style={{ padding:'9px 14px', borderRadius:8, border:'1.5px solid #dde3ed', fontFamily:'inherit', fontSize:14, background:'#fff', cursor:'pointer' }}
                    >
                        <option value="all">Tất cả trạng thái</option>
                        <option value="active">Đang hoạt động</option>
                        <option value="expired">Đã hết hạn</option>
                    </select>
                </div>
            </div>

            <div className="up-table-wrap">
                <table className="up-table noti-table" style={{ tableLayout: 'fixed', width: '100%' }}>
                    <colgroup>
                        <col style={{ width: '130px' }} />
                        <col style={{ width: '16%' }} />
                        <col style={{ width: '26%' }} />
                        <col style={{ width: '150px' }} />
                        <col style={{ width: '140px' }} />
                        <col style={{ width: '150px' }} />
                        <col style={{ width: '120px' }} />
                    </colgroup>
                    <thead>
                        <tr>
                            <th>Loại</th>
                            <th>Tiêu đề</th>
                            <th>Nội dung</th>
                            <th>Đối tượng</th>
                            <th>Ngày gửi</th>
                            <th>Trạng thái</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && (
                            <tr><td colSpan="7" className="up-empty">Đang tải...</td></tr>
                        )}
                        {!loading && items.map((noti) => (
                            <tr key={noti.id}>
                                <td style={{ overflow: 'visible' }}>{getTypeBadge(noti.type)}</td>
                                <td>
                                    <strong style={{ color:'#0d1b2a' }}>{noti.title}</strong>
                                </td>
                                <td style={{ color:'#4a5568', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                                    {noti.content}
                                </td>
                                <td style={{ overflow: 'visible' }}>{getTargetBadge(noti.target)}</td>
                                <td style={{ color:'#8a9bb0', fontSize:13, whiteSpace:'nowrap' }}>
                                    {fmtDate(noti.createdAt)}
                                </td>
                                <td>
                                    <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                                        <Toggle
                                            checked={!!noti.isActive}
                                            disabled={statusUpdatingId === noti.id}
                                            onChange={() => toggleStatus(noti)}
                                        />
                                        <Badge type={noti.isActive ? 'green' : 'gray'}>
                                            {noti.isActive ? 'Hoạt động' : 'Hết hạn'}
                                        </Badge>
                                    </div>
                                </td>
                                <td>
                                    <div className="up-actions">
                                        <Btn variant="purple" size="sm" onClick={() => setViewItem(noti)} title="Xem chi tiết">
                                            <IconEye />
                                        </Btn>
                                        <Btn variant="red" size="sm" onClick={() => deleteNotification(noti)} title="Xóa">
                                            <IconTrash />
                                        </Btn>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {!loading && items.length === 0 && (
                            <tr><td colSpan="7" className="up-empty">
                                {search ? 'Không tìm thấy thông báo nào' : 'Chưa có thông báo nào'}
                            </td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <Pager current={page} total={pages} onChange={setPage} />

            <CreateNotificationModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onSuccess={refresh}
                toast={toast}
            />

            <ViewNotificationModal
                isOpen={!!viewItem}
                onClose={() => setViewItem(null)}
                notification={viewItem}
            />

            <AutoConfigModal
                isOpen={isAutoConfigOpen}
                onClose={() => setIsAutoConfigOpen(false)}
                toast={toast}
            />

            <WarnedStudentsModal
                isOpen={isWarnedOpen}
                onClose={() => setIsWarnedOpen(false)}
                toast={toast}
                onSent={refresh}
            />
        </div>
    );
}