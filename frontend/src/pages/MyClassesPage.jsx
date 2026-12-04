import { useEffect, useMemo, useState } from 'react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import api from '../api/axios';
import { useToast } from '../components/Toast';
import './MyClassesPage.css';

export default function MyClassesPage() {
  const toast = useToast();
  const [classes, setClasses] = useState([]);
  const [available, setAvailable] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('search');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [classCode, setClassCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joining, setJoining] = useState(false);

  const activeIds = useMemo(() => new Set(classes.map(c => Number(c.id || c.classId))), [classes]);

  async function loadClasses() {
    setLoading(true);
    try {
      const res = await api.get('/student/classes');
      setClasses(Array.isArray(res.data) ? res.data : (res.data?.content || []));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không tải được danh sách lớp của bạn.');
    } finally {
      setLoading(false);
    }
  }

  async function loadAvailable(term = '') {
    try {
      const res = await api.get('/student/classes/available', { params: { search: term, page: 0, size: 30 } });
      const rows = Array.isArray(res.data) ? res.data : (res.data?.content || []);
      setAvailable(rows);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không tải được danh sách lớp.');
    }
  }

  useEffect(() => { loadClasses(); loadAvailable(''); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const timer = setTimeout(() => loadAvailable(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  async function joinClass(event) {
    event.preventDefault();
    if (!joinCode.trim()) {
      toast.warning('Vui lòng nhập mã tham gia lớp.');
      return;
    }
    const payload = mode === 'search'
      ? { classId: Number(selectedClassId), joinCode: joinCode.trim() }
      : { classCode: classCode.trim(), joinCode: joinCode.trim() };
    if ((mode === 'search' && !selectedClassId) || (mode === 'code' && !classCode.trim())) {
      toast.warning(mode === 'search' ? 'Vui lòng chọn lớp.' : 'Vui lòng nhập mã lớp.');
      return;
    }
    setJoining(true);
    try {
      await api.post('/student/classes/join', payload);
      toast.success('Tham gia lớp thành công.');
      setJoinCode('');
      setSelectedClassId('');
      setClassCode('');
      await Promise.all([loadClasses(), loadAvailable(search.trim())]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể tham gia lớp.');
    } finally {
      setJoining(false);
    }
  }

  async function leaveClass(item) {
    const ok = window.confirm('Bạn có chắc muốn rời lớp này?');
    if (!ok) return;
    try {
      await api.post(`/student/classes/${item.id || item.classId}/leave`);
      toast.success('Đã rời lớp. Lịch sử điểm danh cũ vẫn được giữ.');
      await Promise.all([loadClasses(), loadAvailable(search.trim())]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể rời lớp.');
    }
  }

  return (
    <div className="my-classes-page">
      <Header />
      <main className="my-classes-main">
        <div className="my-classes-heading">
          <div><h1>Lớp của tôi</h1><p>Quản lý các lớp bạn đang tham gia và thêm lớp mới bằng mã tham gia.</p></div>
          <span className="my-classes-count">{classes.length} lớp đang tham gia</span>
        </div>

        <section className="my-classes-panel">
          <h2>Lớp đang tham gia</h2>
          {loading ? <p>Đang tải...</p> : classes.length === 0 ? (
            <div className="my-classes-empty">Bạn chưa tham gia lớp nào.</div>
          ) : (
            <div className="my-classes-grid">
              {classes.map(item => (
                <article className="my-class-card" key={item.id || item.classId}>
                  <div className="my-class-code">{item.code || item.classCode}</div>
                  <h3>{item.name || item.className}</h3>
                  <p>{item.teacher ? `Giảng viên: ${item.teacher}` : 'Chưa cập nhật giảng viên'}</p>
                  <p className="my-class-joined">Tham gia: {item.joinedAt ? new Date(item.joinedAt).toLocaleString('vi-VN') : '—'}</p>
                  <button className="my-class-leave" onClick={() => leaveClass(item)}>Rời lớp</button>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="my-classes-panel join-panel">
          <h2>Tham gia lớp mới</h2>
          <div className="join-mode-tabs">
            <button className={mode === 'search' ? 'active' : ''} onClick={() => setMode('search')}>Tìm/chọn lớp</button>
            <button className={mode === 'code' ? 'active' : ''} onClick={() => setMode('code')}>Nhập mã lớp</button>
          </div>
          <form className="join-class-form" onSubmit={joinClass}>
            {mode === 'search' ? (
              <>
                <label>Tìm lớp<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tên lớp, mã lớp hoặc giảng viên" /></label>
                <label>Chọn lớp
                  <select value={selectedClassId} onChange={e => setSelectedClassId(e.target.value)}>
                    <option value="">-- Chọn lớp --</option>
                    {available.filter(c => !activeIds.has(Number(c.id || c.classId))).map(c => (
                      <option key={c.id || c.classId} value={c.id || c.classId}>{c.code || c.classCode} — {c.name || c.className}</option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <label>Mã lớp<input value={classCode} onChange={e => setClassCode(e.target.value)} placeholder="VD: DHTMDT18A" /></label>
            )}
            <label>Mã tham gia<input value={joinCode} onChange={e => setJoinCode(e.target.value)} placeholder="Nhập mã tham gia do giảng viên/Admin cung cấp" autoComplete="off" /></label>
            <button className="join-submit" disabled={joining}>{joining ? 'Đang tham gia...' : 'Tham gia lớp'}</button>
          </form>
        </section>
      </main>
      <Footer />
    </div>
  );
}
