import { useState, useEffect } from 'react';
import api from '../../api/axios';
import { useToast } from '../../components/Toast';
import './ClassesPage.css';
import { useConfirm } from '../../components/ConfirmDialog';
import { IconEye, IconUsers, IconEdit, IconTrash } from '../../components/ActionIcons';
import { getAuthFullName } from '../../utils/authSession';

const PAGE_SIZE = 6;

const validate = (f) => {
    if (!f.name?.trim())    return 'Tên lớp không được để trống!';
    if (!f.code?.trim())    return 'Mã lớp không được để trống!';
    if (!f.teacher?.trim()) return 'Giáo viên không được để trống!';
    if (!f.maxStudents || Number(f.maxStudents) < 1) return 'Sĩ số phải lớn hơn 0!';
    return null;
};

const empty = { name:'', code:'', description:'', teacher:'', maxStudents:'' };

const Btn = ({ variant='default', size='md', onClick, title, children }) => {
    const vs = { default:{background:'#eee',color:'#333',border:'1.5px solid transparent'}, blue:{background:'#1565c0',color:'#fff',border:'1.5px solid #1565c0'}, green:{background:'#2e7d32',color:'#fff',border:'1.5px solid #2e7d32'}, red:{background:'#c62828',color:'#fff',border:'1.5px solid #c62828'}, ghost:{background:'#f0f7ff',color:'#1565c0',border:'1px solid #bbdefb'} };
    const ss = { md:{padding:'8px 16px',fontSize:14}, sm:{padding:'5px 9px',fontSize:12} };
    return <button onClick={onClick} title={title} style={{ display:'inline-flex',alignItems:'center',gap:5,borderRadius:7,fontFamily:'inherit',fontWeight:600,cursor:'pointer',transition:'all 0.18s',...vs[variant],...ss[size] }}>{children}</button>;
};

const Badge = ({ type, children }) => {
    const cs = { green:{bg:'#e8f5e9',c:'#2e7d32'}, orange:{bg:'#fff3e0',c:'#e65100'}, blue:{bg:'#e3f2fd',c:'#1565c0'}, red:{bg:'#ffebee',c:'#c62828'} };
    const s = cs[type]||cs.blue;
    return <span style={{ display:'inline-flex',alignItems:'center',padding:'3px 10px',borderRadius:20,fontSize:12,fontWeight:600,whiteSpace:'nowrap',background:s.bg,color:s.c }}>{children}</span>;
};

function Modal({ title, onClose, children }) {
    return (
        <div className="cp-modal-overlay">
            <div className="cp-modal">
                <div className="cp-modal-header">
                    <h3>{title}</h3>
                    <button className="cp-modal-close" onClick={onClose}>×</button>
                </div>
                {children}
            </div>
        </div>
    );
}

function Pager({ current, total, onChange }) {
    if (total <= 1) return null;
    return (
        <div className="cp-pager">
            <button className="cp-pager__btn" disabled={current===0} onClick={() => onChange(current-1)}>‹</button>
            {Array.from({ length: total }, (_, i) => (
                <button key={i} className={`cp-pager__btn ${i===current?'active':''}`} onClick={() => onChange(i)}>{i+1}</button>
            ))}
            <button className="cp-pager__btn" disabled={current===total-1} onClick={() => onChange(current+1)}>›</button>
        </div>
    );
}

export default function ClassesPage() {
    const toast = useToast();
    const confirm = useConfirm();
    const [items,   setItems]   = useState([]);
    const [total,   setTotal]   = useState(0);
    const [pages,   setPages]   = useState(0);
    const [page,    setPage]    = useState(0);
    const [search,  setSearch]  = useState('');
    const [loading, setLoading] = useState(false);
    const [modal,   setModal]   = useState(false);
    const [editId,  setEditId]  = useState(null);
    const [form,    setForm]    = useState({ ...empty });
    const [error,   setError]   = useState('');
    const [trigger, setTrigger] = useState(0);
    const [viewing, setViewing] = useState(null);
    const [memberClass, setMemberClass] = useState(null);
    const [members, setMembers] = useState([]);
    const [memberQ, setMemberQ] = useState('');
    const [memberPage, setMemberPage] = useState(0);
    const [memberPages, setMemberPages] = useState(0);
    const [memberLoading, setMemberLoading] = useState(false);
    const [memberError, setMemberError] = useState('');
    const [memberTrigger, setMemberTrigger] = useState(0);
    const [candidateOpen, setCandidateOpen] = useState(false);
    const [candidateQ, setCandidateQ] = useState('');
    const [candidates, setCandidates] = useState([]);
    const [selectedCandidateIds, setSelectedCandidateIds] = useState([]);
    const [candidatePage, setCandidatePage] = useState(0);
    const [candidatePages, setCandidatePages] = useState(0);
    const [candidateLoading, setCandidateLoading] = useState(false);
    const [candidateError, setCandidateError] = useState('');

    const refresh = () => setTrigger(v => v + 1);

    useEffect(() => { setPage(0); }, [search]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        api.get('/classes', { params:{ search, page, size: PAGE_SIZE } })
            .then(res => {
                if (cancelled) return;
                setItems(res.data.content       ?? []);
                setPages(res.data.totalPages    ?? 0);
                setTotal(res.data.totalElements ?? 0);
            })
            .catch((e) => {
                if (cancelled) return;
                setItems([]);
                setPages(0);
                setTotal(0);
                toast.error(e.response?.data?.message || 'Không thể tải danh sách lớp học.');
            })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [search, page, trigger]);

    useEffect(() => {
        if (!memberClass) return;
        let cancelled = false;
        setMemberLoading(true);
        setMemberError('');
        const timer = setTimeout(() => {
            api.get(`/classes/${memberClass.id}/students`, { params:{ q: memberQ, page: memberPage, size: 12 } })
                .then(res => {
                    if (cancelled) return;
                    setMembers(res.data.content ?? []);
                    setMemberPages(res.data.totalPages ?? 0);
                })
                .catch(e => {
                    if (cancelled) return;
                    setMembers([]);
                    setMemberPages(0);
                    setMemberError(e.response?.data?.message || 'Không thể tải danh sách sinh viên.');
                })
                .finally(() => { if (!cancelled) setMemberLoading(false); });
        }, 200);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [memberClass, memberQ, memberPage, memberTrigger]);

    useEffect(() => {
        if (!candidateOpen || !memberClass) return;
        let cancelled = false;
        setCandidateLoading(true);
        setCandidateError('');
        const timer = setTimeout(() => {
            api.get(`/classes/${memberClass.id}/students/search`, { params:{ q: candidateQ, page: candidatePage, size: 8 } })
                .then(res => {
                    if (cancelled) return;
                    setCandidates(res.data.content ?? []);
                    setCandidatePages(res.data.totalPages ?? 0);
                })
                .catch(e => {
                    if (cancelled) return;
                    setCandidates([]);
                    setCandidatePages(0);
                    setCandidateError(e.response?.data?.message || 'Không thể tìm sinh viên.');
                })
                .finally(() => { if (!cancelled) setCandidateLoading(false); });
        }, 350);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [candidateOpen, candidateQ, candidatePage, memberClass]);

    const openAdd  = () => {
        const defaultTeacher = getAuthFullName() || '';
        const teacherVal = defaultTeacher && defaultTeacher.toLowerCase() !== 'admin' ? defaultTeacher : '';
        setForm({ ...empty, teacher: teacherVal });
        setEditId(null); setError(''); setModal(true);
    };
    const openEdit = (c) => { setForm({ name:c.name||'', code:c.code||'', description:c.description||'', teacher:c.teacher||'', maxStudents:c.maxStudents||'' }); setEditId(c.id); setError(''); setModal(true); };
    const close    = () => { setModal(false); setError(''); };

    const submit = async () => {
        const err = validate(form);
        if (err) { setError(err); return; }
        try {
            if (editId) { await api.put(`/classes/${editId}`, form); toast.success('Cập nhật lớp thành công!'); }
            else        { await api.post('/classes', form);          toast.success('Thêm lớp thành công!');     }
            close(); refresh();
        } catch (e) {
            const msg = e.response?.data?.message || 'Lỗi không xác định';
            setError(msg); toast.error(msg);
        }
    };

const remove = async (c) => {
    const ok = await confirm({
        title: 'Xóa lớp học',
        message: `Xóa lớp "${c.name}"? Không thể hoàn tác!`,
        confirmText: 'Xóa',
        variant: 'danger',
    });
    if (!ok) return;

    try {
        const res = await api.delete(`/classes/${c.id}`);
        toast.success(res.data?.message || 'Đã xóa lớp học.');
        const newTotal = total - 1;
        const maxPage  = Math.max(0, Math.ceil(newTotal / PAGE_SIZE) - 1);
        const next     = Math.min(page, maxPage);
        if (next !== page) setPage(next); else refresh();
    } catch (e) {
        toast.error(e.response?.data?.message || 'Xóa thất bại!');
    }
};

    const openMembers = (c) => {
        setMemberClass(c);
        setMembers([]);
        setMemberError('');
        setMemberPage(0);
        setMemberTrigger(v => v + 1);
    };

    const closeMembers = () => {
        setCandidateOpen(false);
        setMemberClass(null);
        setMembers([]);
    };

    const openAddStudent = () => {
        setCandidateQ('');
        setCandidatePage(0);
        setCandidateOpen(true);
    };

    const addStudent = async (student) => {
        if (!memberClass || student.activeInClass) return;
        try {
            const res = await api.post(`/classes/${memberClass.id}/students/${student.subjectId}`);
            toast.success(res.data?.message || 'Đã thêm sinh viên vào lớp.');
            setCandidateOpen(false);
            setMemberClass(c => c ? { ...c, totalSubjects: (c.totalSubjects ?? 0) + 1 } : c);
            setMemberTrigger(v => v + 1);
            refresh();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Không thể thêm sinh viên vào lớp.');
        }
    };

    const kickStudent = async (student) => {
        if (!memberClass) return;
        const ok = await confirm({
            title: 'Xóa sinh viên khỏi lớp',
            message: 'Bạn có chắc muốn xóa sinh viên này khỏi lớp?',
            confirmText: 'Kick',
            variant: 'danger',
        });
        if (!ok) return;
        try {
            const res = await api.delete(`/classes/${memberClass.id}/students/${student.subjectId}`);
            toast.success(res.data?.message || 'Đã xóa sinh viên khỏi lớp.');
            setMemberClass(c => c ? { ...c, totalSubjects: Math.max(0, (c.totalSubjects ?? 1) - 1) } : c);
            setMemberTrigger(v => v + 1);
            refresh();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Không thể xóa sinh viên khỏi lớp.');
        }
    };

    const regenerateJoinCode = async (c) => {
        const ok = await confirm({
            title: 'Tạo lại mã tham gia',
            message: `Mã tham gia cũ của lớp "${c.name}" sẽ mất hiệu lực ngay. Tiếp tục?`,
            confirmText: 'Tạo mã mới',
            variant: 'danger',
        });
        if (!ok) return;
        try {
            const res = await api.post(`/classes/${c.id}/regenerate-join-code`);
            const next = res.data;
            toast.success('Đã tạo mã tham gia mới.');
            setViewing(v => v?.id === c.id ? { ...v, ...next } : v);
            refresh();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Không thể tạo lại mã tham gia.');
        }
    };

    const set   = (k, v) => setForm(p => ({ ...p, [k]: v }));
    const fmt = (dt) => {
    if (!dt) return '—';
    const d = new Date(dt + (dt.includes('T') ? '' : 'T00:00:00'));
    return d.toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric' });
};
    const fmtDT = (dt)   => dt ? new Date(dt).toLocaleString('vi-VN')    : '—';

    return (
        <div className="cp-page">
            <div className="cp-header">
                <div>
                    <h2 className="cp-title">Quản lý Lớp học</h2>
                    <p className="cp-sub">Tổng cộng {total} lớp trong hệ thống</p>
                </div>
            </div>

            <div className="cp-toolbar">
                <div className="cp-toolbar__left">
                    <input className="cp-input cp-search" placeholder="Tìm tên, mã, giáo viên..."
                        value={search} onChange={e => setSearch(e.target.value)} />
                    <Btn variant="green" onClick={openAdd}>+ Thêm lớp</Btn>
                </div>
            </div>

            <div className="cp-table-wrap">
                <table className="cp-table">
                    <colgroup>
                        <col className="cp-col-ma"  />
                        <col className="cp-col-ten" />
                        <col className="cp-col-gv"  />
                        <col className="cp-col-gv"  />
                        <col className="cp-col-ss"  />
                        <col className="cp-col-sv"  />
                        <col className="cp-col-ns"  />
                        <col className="cp-col-act" />
                    </colgroup>
                    <thead>
                        <tr>
                            <th>Mã lớp</th>
                            <th>Tên lớp</th>
                            <th>Giáo viên</th>
                            <th>Mã tham gia</th>
                            <th>Sĩ số</th>
                            <th>Số SV</th>
                            <th>Ngày tạo</th>
                            <th>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && <tr><td colSpan={8} className="cp-empty">Đang tải...</td></tr>}
                        {!loading && items.map((c) => (
                            <tr key={c.id}>
                                <td><Badge type="blue">{c.code}</Badge></td>
                                <td><strong style={{ color:'#0d1b2a' }}>{c.name}</strong></td>
                                <td style={{ color:'#4a5568' }}>{c.teacher || <span className="cp-muted">—</span>}</td>
                                <td><code style={{fontWeight:700,color:'#7b1fa2'}}>{c.joinCode || '—'}</code></td>
                                <td style={{ color:'#4a5568', textAlign:'center' }}>{c.maxStudents ?? <span className="cp-muted">—</span>}</td>
                                <td style={{ textAlign:'center' }}>
                                    <span style={{ fontWeight:700, color:'#1565c0' }}>{c.totalSubjects ?? 0}</span>
                                </td>
                                <td style={{ color:'#8a9bb0', fontSize:13 }}>{fmt(c.createdAt)}</td>
                                <td>
                                    <div className="cp-actions">
                                        <Btn variant="ghost" size="sm" onClick={() => setViewing(c)} title="Xem chi tiết"><IconEye /></Btn>
                                        <Btn variant="green" size="sm" onClick={() => openMembers(c)} title="Sinh viên"><IconUsers /></Btn>
                                        <Btn variant="blue"  size="sm" onClick={() => openEdit(c)}   title="Sửa"><IconEdit /></Btn>
                                        <Btn variant="red"   size="sm" onClick={() => remove(c)}     title="Xóa"><IconTrash /></Btn>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {!loading && items.length === 0 && (
                            <tr><td colSpan={8} className="cp-empty">
                                {search ? 'Không tìm thấy kết quả' : 'Chưa có lớp nào'}
                            </td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <Pager current={page} total={pages} onChange={setPage} />

            {/* Modal thêm/sửa */}
            {modal && (
                <Modal title={editId ? 'Sửa lớp học' : 'Thêm lớp mới'} onClose={close}>
                    {error && <div className="cp-error">{error}</div>}
                    <div className="cp-form-grid">
                        <div className="cp-form-field">
                            <label className="cp-label">Tên lớp *</label>
                            <input className="cp-input" placeholder="VD: 12A1" value={form.name} onChange={e => set('name', e.target.value)}/>
                        </div>
                        <div className="cp-form-field">
                            <label className="cp-label">Mã lớp *</label>
                            <input className="cp-input" placeholder="VD: 12A1-2024" value={form.code} onChange={e => set('code', e.target.value)}/>
                        </div>
                        <div className="cp-form-field">
                            <label className="cp-label">Giáo viên phụ trách *</label>
                            <input className="cp-input" placeholder="Tên giáo viên" value={form.teacher} onChange={e => set('teacher', e.target.value)}/>
                        </div>
                        <div className="cp-form-field">
                            <label className="cp-label">Sĩ số tối đa *</label>
                            <input type="number" className="cp-input" placeholder="VD: 45" value={form.maxStudents} onChange={e => set('maxStudents', e.target.value)}/>
                        </div>
                        
                        
                    </div>
                    <div className="cp-modal-footer">
                        <Btn onClick={close}>Hủy</Btn>
                        <Btn variant="blue" onClick={submit}>{editId ? 'Lưu thay đổi' : 'Thêm mới'}</Btn>
                    </div>
                </Modal>
            )}

            {/* Modal xem chi tiết */}
            {viewing && (
                <Modal title="Chi tiết lớp học" onClose={() => setViewing(null)}>
                    <div className="cp-detail-header">
                        <div className="cp-detail-avatar">
                            {viewing.name?.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                            <h2 className="cp-detail-name">{viewing.name}</h2>
                            <Badge type="blue">{viewing.code}</Badge>
                        </div>
                    </div>
                    {[
                        { label: 'Mã lớp',            value: viewing.code                              },
                        { label: 'Mã tham gia',        value: viewing.joinCode                          },
                        { label: 'Giáo viên',          value: viewing.teacher                           },
                        { label: 'Sĩ số tối đa',       value: viewing.maxStudents ? `${viewing.maxStudents} sinh viên` : null },
                        { label: 'Số sinh viên hiện tại', value: viewing.totalSubjects != null ? `${viewing.totalSubjects} sinh viên` : null },
                        { label: 'Mô tả',              value: viewing.description                       },
                        { label: 'Ngày tạo',           value: fmtDT(viewing.createdAt)                 },
                    ].map(f => (
                        <div key={f.label} className="cp-detail-row">
                            <span className="cp-detail-label">{f.label}</span>
                            <span className="cp-detail-value">{f.value || '—'}</span>
                        </div>
                    ))}
                    <div className="cp-modal-footer">
                        <Btn onClick={() => setViewing(null)}>Đóng</Btn>
                        <Btn variant="ghost" onClick={() => regenerateJoinCode(viewing)}>Tạo lại mã tham gia</Btn>
                        <Btn variant="blue" onClick={() => { setViewing(null); openEdit(viewing); }}>Chỉnh sửa</Btn>
                    </div>
                </Modal>
            )}
            {memberClass && (
                <Modal title={`Sinh viên lớp ${memberClass.name}`} onClose={closeMembers}>
                    <div className="cp-member-modal">
                        <div className="cp-member-summary">
                            <div><span>Mã lớp</span><strong>{memberClass.code}</strong></div>
                            <div><span>Giảng viên</span><strong>{memberClass.teacher || '—'}</strong></div>
                            <div><span>Mã tham gia</span><strong>{memberClass.joinCode || '—'}</strong></div>
                            <div><span>Sĩ số</span><strong>{memberClass.totalSubjects ?? 0} / {memberClass.maxStudents ?? '—'}</strong></div>
                        </div>
                        <div className="cp-member-toolbar">
                            <div style={{ flex: 1 }}>
                                <input
                                    className="cp-input"
                                    placeholder="Tìm nhanh MSSV / họ tên trong lớp..."
                                    value={memberQ}
                                    onChange={e => { setMemberQ(e.target.value); setMemberPage(0); }}
                                />
                            </div>
                            <Btn variant="green" onClick={() => { setSelectedCandidateIds([]); openAddStudent(); }}>+ Thêm sinh viên</Btn>
                        </div>
                        <div className="cp-member-table-wrap">
                            {memberError && <div className="cp-error">{memberError}</div>}
                            <table className="cp-member-table">
                                <thead><tr><th>MSSV</th><th>Họ và tên</th><th>Khuôn mặt</th><th>Ngày tham gia</th><th>Thao tác</th></tr></thead>
                                <tbody>
                                    {memberLoading && <tr><td colSpan={5} className="cp-empty">Đang tải...</td></tr>}
                                    {!memberLoading && members.map(m => (
                                        <tr key={m.subjectId}>
                                            <td>{m.studentCode || '—'}</td>
                                            <td title={m.fullName || ''}>
                                                <div>{m.fullName || '—'}</div>
                                                {m.username && <div style={{ fontSize: 11, color: '#64748b' }}>@{m.username}</div>}
                                            </td>
                                            <td><Badge type={m.isTrained ? 'green' : 'orange'}>{m.isTrained ? 'Đã có mặt' : 'Chưa có mặt'}</Badge></td>
                                            <td>{fmtDT(m.joinedAt)}</td>
                                            <td><Btn variant="red" size="sm" onClick={() => kickStudent(m)}>Xóa khỏi lớp</Btn></td>
                                        </tr>
                                    ))}
                                    {!memberLoading && members.length === 0 && <tr><td colSpan={5} className="cp-empty">Lớp chưa có sinh viên phù hợp</td></tr>}
                                </tbody>
                            </table>
                        </div>
                        <Pager current={memberPage} total={memberPages} onChange={setMemberPage} />
                    </div>
                </Modal>
            )}

            {candidateOpen && memberClass && (
                <Modal title="Thêm sinh viên vào lớp" onClose={() => setCandidateOpen(false)}>
                    <div className="cp-member-modal">
                        <div className="cp-candidate-search" style={{ display:'flex', gap:8, alignItems:'center' }}>
                            <input className="cp-input" style={{ flex: 1 }} value={candidateQ}
                                onChange={e => { setCandidateQ(e.target.value); setCandidatePage(0); }}
                                placeholder="Tìm theo MSSV, họ tên hoặc username..." />
                            {selectedCandidateIds.length > 0 && (
                                <Btn variant="blue" onClick={async () => {
                                    try {
                                        const res = await api.post(`/classes/${memberClass.id}/students/bulk`, { subjectIds: selectedCandidateIds });
                                        toast.success(res.data?.message || 'Đã thêm sinh viên!');
                                        setSelectedCandidateIds([]);
                                        setMemberTrigger(v => v + 1);
                                        refresh();
                                        setCandidateOpen(false);
                                    } catch (e) {
                                        toast.error(e.response?.data?.message || 'Thêm thất bại!');
                                    }
                                }}>
                                    Thêm ({selectedCandidateIds.length})
                                </Btn>
                            )}
                        </div>
                        {candidateError && <div className="cp-error">{candidateError}</div>}
                        <div className="cp-member-table-wrap">
                            <table className="cp-member-table cp-candidate-table">
                                <thead><tr><th style={{ width: 32 }}></th><th>MSSV</th><th>Họ và tên</th><th>Username</th><th>Thao tác</th></tr></thead>
                                <tbody>
                                    {candidateLoading && <tr><td colSpan={5} className="cp-empty">Đang tìm...</td></tr>}
                                    {!candidateLoading && candidates.map(c => {
                                        const checked = selectedCandidateIds.includes(c.subjectId);
                                        return (
                                            <tr key={c.subjectId}>
                                                <td>
                                                    {!c.activeInClass && (
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => setSelectedCandidateIds(prev =>
                                                                prev.includes(c.subjectId)
                                                                    ? prev.filter(id => id !== c.subjectId)
                                                                    : [...prev, c.subjectId]
                                                            )}
                                                        />
                                                    )}
                                                </td>
                                                <td>{c.studentCode || '—'}</td>
                                                <td title={c.fullName || ''}>{c.fullName || '—'}</td>
                                                <td title={c.username || ''}>{c.username || '—'}</td>
                                                <td>{c.activeInClass ? <Badge type="green">Đã tham gia</Badge> : <Btn variant="green" size="sm" onClick={() => addStudent(c)}>Thêm</Btn>}</td>
                                            </tr>
                                        );
                                    })}
                                    {!candidateLoading && candidates.length === 0 && (
                                        <tr><td colSpan={5} className="cp-empty">
                                            {candidateQ.trim()
                                                ? 'Không tìm thấy sinh viên phù hợp.'
                                                : 'Nhập MSSV, họ tên hoặc username để tìm sinh viên thêm vào lớp.'}
                                        </td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pager current={candidatePage} total={candidatePages} onChange={setCandidatePage} />
                    </div>
                </Modal>
            )}
        </div>
    );
}