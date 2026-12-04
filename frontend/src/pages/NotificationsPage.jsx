import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { useToast } from '../components/Toast';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { IconAlertCircle, IconCheckCircle, IconInfoCircle, IconXCircle } from '../components/ActionIcons';
import './NotificationsPage.css';

function IconBell() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </svg>
  );
}

function IconClock() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/>
      <polyline points="12 6 12 12 16 14"/>
    </svg>
  );
}

function IconTrash() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6"/>
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
      <line x1="10" y1="11" x2="10" y2="17"/>
      <line x1="14" y1="11" x2="14" y2="17"/>
    </svg>
  );
}

function IconMarkRead() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
      <polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
  );
}

function IconX() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  );
}

function IconEmpty() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
      <circle cx="12" cy="8" r="1"/>
    </svg>
  );
}

const PAGE_SIZE = 20;

export default function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [filter, setFilter] = useState('ALL'); // ALL | UNREAD
  const [selected, setSelected] = useState(null); // notification detail modal

  const fetchNotifications = useCallback(async (pageToLoad, append = false) => {
    append ? setLoadingMore(true) : setLoading(true);
    try {
      const res = await api.get('/notifications', { params: { page: pageToLoad, size: PAGE_SIZE } });
      const data = res.data?.content ?? res.data;
      const list = Array.isArray(data) ? data : [];
      setHasMore(list.length === PAGE_SIZE);
      setNotifications(prev => append ? [...prev, ...list] : list);
    } catch (error) {
      console.error('Lỗi tải thông báo:', error);
      toast.error('Không thể tải thông báo');
    } finally {
      append ? setLoadingMore(false) : setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    setPage(0);
    fetchNotifications(0, false);
  }, [fetchNotifications]);

  const handleLoadMore = () => {
    const next = page + 1;
    setPage(next);
    fetchNotifications(next, true);
  };

  const markAsRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications(prev => prev.map(n => (n.id === id ? { ...n, isRead: true } : n)));
      setSelected(prev => (prev && prev.id === id ? { ...prev, isRead: true } : prev));
    } catch (error) {
      console.error('Lỗi đánh dấu đã đọc:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch (error) {
      console.error('Lỗi đánh dấu tất cả:', error);
    }
  };

  const deleteNotification = async (id) => {
    try {
      await api.delete(`/notifications/${id}`);
      setNotifications(prev => prev.filter(n => n.id !== id));
      setSelected(prev => (prev && prev.id === id ? null : prev));
    } catch (error) {
      console.error('Lỗi xóa thông báo:', error);
      toast.error('Xóa thông báo thất bại');
    }
  };

  const deleteAllNotifications = async () => {
    try {
      await api.delete('/notifications');
      setNotifications([]);
      setSelected(null);
    } catch (error) {
      console.error('Lỗi xóa tất cả:', error);
      toast.error('Xóa tất cả thất bại');
    }
  };

  const openDetail = (notif) => {
    setSelected(notif);
    if (!notif.isRead) markAsRead(notif.id);
  };

  const formatTime = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Vừa xong';
    if (diffMins < 60) return `${diffMins} phút trước`;
    if (diffHours < 24) return `${diffHours} giờ trước`;
    return `${diffDays} ngày trước`;
  };

  const formatFullTime = (dateString) =>
    new Date(dateString).toLocaleString('vi-VN', {
      hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
    });

  const getTypeIcon = (type) => {
    switch (type?.toUpperCase()) {
      case 'SUCCESS': return <IconCheckCircle style={{ color: '#2e7d32' }} />;
      case 'WARNING': return <IconAlertCircle style={{ color: '#e65100' }} />;
      case 'ERROR': return <IconXCircle style={{ color: '#c62828' }} />;
      default: return <IconInfoCircle style={{ color: '#1565c0' }} />;
    }
  };

  const visibleNotifications = filter === 'UNREAD'
    ? notifications.filter(n => !n.isRead)
    : notifications;

  const unreadCount = notifications.filter(n => !n.isRead).length;

  return (
    <>
      <Header />
      <div className="notifications-page">
        <div className="notifications-page__container">
          <div className="notifications-page__topbar">
            <div className="notifications-page__title">
              <IconBell />
              <h1>Tất cả thông báo</h1>
              {unreadCount > 0 && <span className="notifications-page__badge">{unreadCount} chưa đọc</span>}
            </div>

            <div className="notifications-page__actions">
              <button className="notifications-page__btn" onClick={markAllAsRead}>
                <IconMarkRead /> Đánh dấu đã đọc
              </button>
              <button className="notifications-page__btn danger" onClick={deleteAllNotifications}>
                <IconTrash /> Xóa tất cả
              </button>
            </div>
          </div>

          <div className="notifications-page__tabs">
            <button
              className={`notifications-page__tab ${filter === 'ALL' ? 'active' : ''}`}
              onClick={() => setFilter('ALL')}
            >
              Tất cả
            </button>
            <button
              className={`notifications-page__tab ${filter === 'UNREAD' ? 'active' : ''}`}
              onClick={() => setFilter('UNREAD')}
            >
              Chưa đọc {unreadCount > 0 && `(${unreadCount})`}
            </button>
          </div>

          <div className="notifications-page__list">
            {loading ? (
              <div className="notifications-page__loading">
                <div className="loading-spinner"></div>
                <span>Đang tải thông báo...</span>
              </div>
            ) : visibleNotifications.length === 0 ? (
              <div className="notifications-page__empty">
                <IconEmpty />
                <p>Không có thông báo nào</p>
                <span>Bạn sẽ nhận được thông báo khi có hoạt động mới</span>
              </div>
            ) : (
              visibleNotifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`notifications-page__item ${!notif.isRead ? 'unread' : ''}`}
                  onClick={() => openDetail(notif)}
                >
                  <div className="notifications-page__item-icon">{getTypeIcon(notif.type)}</div>
                  <div className="notifications-page__item-content">
                    <div className="notifications-page__item-title">
                      {notif.title}
                      {!notif.isRead && <span className="notifications-page__dot"></span>}
                    </div>
                    <div className="notifications-page__item-message">{notif.message}</div>
                    <div className="notifications-page__item-time">
                      <IconClock />
                      <span>{formatTime(notif.createdAt)}</span>
                    </div>
                  </div>
                  <button
                    className="notifications-page__item-delete"
                    onClick={(e) => { e.stopPropagation(); deleteNotification(notif.id); }}
                    title="Xóa"
                  >
                    <IconTrash />
                  </button>
                </div>
              ))
            )}
          </div>

          {!loading && hasMore && visibleNotifications.length > 0 && (
            <div className="notifications-page__more">
              <button className="notifications-page__load-more" onClick={handleLoadMore} disabled={loadingMore}>
                {loadingMore ? 'Đang tải...' : 'Tải thêm'}
              </button>
            </div>
          )}
        </div>
      </div>
      <Footer />

      {selected && (
        <div className="notification-detail-overlay" onClick={() => setSelected(null)}>
          <div className="notification-detail-modal" onClick={(e) => e.stopPropagation()}>
            <button className="notification-detail-close" onClick={() => setSelected(null)}>
              <IconX />
            </button>
            <div className="notification-detail-icon">{getTypeIcon(selected.type)}</div>
            <h2 className="notification-detail-title">{selected.title}</h2>
            <div className="notification-detail-time">
              <IconClock /> <span>{formatFullTime(selected.createdAt)}</span>
            </div>
            <p className="notification-detail-message">{selected.message}</p>
            <div className="notification-detail-footer">
              <button
                className="notifications-page__btn danger"
                onClick={() => deleteNotification(selected.id)}
              >
                <IconTrash /> Xóa thông báo
              </button>
              <button className="notifications-page__btn primary" onClick={() => setSelected(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}