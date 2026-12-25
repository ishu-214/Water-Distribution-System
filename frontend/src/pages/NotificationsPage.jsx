import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react';
import api from '../api/client';
import ConfirmModal from '../components/ConfirmModal';
import { notifyDataChanged, useDataSync } from '../hooks/useDataSync';

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(() => {
    api
      .get('/notifications')
      .then((res) => {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load notifications'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useDataSync(load);

  const markRead = async (id) => {
    setError('');
    try {
      await api.patch(`/notifications/${id}/read`);
      notifyDataChanged();
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to mark notification as read');
    }
  };

  const markAllRead = async () => {
    setError('');
    try {
      await api.patch('/notifications/read-all');
      notifyDataChanged();
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to mark all notifications as read');
    }
  };

  const confirmDeleteAll = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError('');
    setError('');
    setSuccess('');
    try {
      const { data } = await api.delete('/notifications');
      setConfirmOpen(false);
      setSuccess(data.message || `Deleted ${data.deletedCount ?? 0} notifications.`);
      notifyDataChanged();
      load();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to delete notifications.';
      setDeleteError(msg);
      setError(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="card">
        <div className="card-title">
          <span className="card-title-group">
            <Bell size={18} color="var(--cyan)" /> In-App Notifications ({unreadCount} unread)
          </span>
          <div className="header-actions">
            {unreadCount > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={markAllRead}>
                <CheckCheck size={14} /> Mark All Read
              </button>
            )}
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={notifications.length === 0 || deleting}
              onClick={() => {
                setDeleteError('');
                setConfirmOpen(true);
              }}
            >
              <Trash2 size={14} /> Delete All Notifications
            </button>
          </div>
        </div>

        {notifications.length === 0 ? (
          <div className="empty-state">No notifications yet.</div>
        ) : (
          <div className="pipeline-health-list">
            {notifications.map((n) => (
              <div
                key={n._id}
                className="pipeline-health-item"
                style={{ opacity: n.isRead ? 0.7 : 1, borderColor: n.isRead ? 'var(--border)' : 'var(--primary)' }}
              >
                <div className="pipeline-health-header">
                  <div>
                    <div className="cell-strong">{n.title}</div>
                    <div className="cell-muted">{n.message}</div>
                    <div className="cell-muted" style={{ marginTop: '0.25rem' }}>
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                  {!n.isRead && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => markRead(n._id)}>
                      <Check size={14} /> Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={confirmOpen}
        title="Delete All Notifications?"
        subjectLabel="Scope"
        subjectName={`Your ${notifications.length} notification(s)`}
        warningText="This will permanently clear all notifications belonging to your account. Other users' notifications will not be affected."
        confirmLabel="Delete All Notifications"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDeleteAll}
        onCancel={() => {
          if (!deleting) setConfirmOpen(false);
        }}
      />
    </div>
  );
}
