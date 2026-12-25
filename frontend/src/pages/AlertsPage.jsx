import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useDataSync } from '../hooks/useDataSync';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';

export default function AlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [alertToDelete, setAlertToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = useCallback(() => {
    const query = new URLSearchParams({ page: String(page), limit: '10' });
    if (statusFilter !== 'all') query.set('status', statusFilter);

    api
      .get(`/alerts?${query.toString()}`)
      .then((res) => {
        const items = res.data.data || [];
        const pag = res.data.pagination || { total: items.length, page: 1, limit: 10, totalPages: 1 };
        if (page > pag.totalPages && pag.totalPages >= 1) {
          setPage(pag.totalPages);
          return;
        }
        setAlerts(items);
        setPagination(pag);
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load leakage alerts'))
      .finally(() => setLoading(false));
  }, [page, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useDataSync(load);

  const acknowledge = async (id) => {
    try {
      await api.patch(`/alerts/${id}/acknowledge`);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to acknowledge alert');
    }
  };

  const resolve = async (id) => {
    try {
      await api.patch(`/alerts/${id}/resolve`, { status: 'resolved', resolutionNotes: 'Verified and repaired.' });
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to resolve alert');
    }
  };

  const verifyAlert = async (id) => {
    try {
      await api.patch(`/alerts/${id}/verify`, { note: 'Verified leakage via operator review' });
      setSuccess('Leakage alert verified.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to verify alert');
    }
  };

  const markFalseAlarm = async (id) => {
    const reason = window.prompt('Enter mandatory reason for marking this alert as a false alarm:');
    if (!reason || !reason.trim()) return;
    try {
      await api.patch(`/alerts/${id}/false-alarm`, { reason: reason.trim() });
      setSuccess('Alert marked as false alarm.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to mark false alarm');
    }
  };

  const createIncidentFromAlert = async (alert) => {
    setError('');
    setSuccess('');
    try {
      const { data } = await api.post('/incidents', { alertId: alert._id });
      setSuccess(`Incident ${data.incidentCode} created from verified alert.`);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create incident');
    }
  };

  const confirmDelete = async () => {
    if (!alertToDelete || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/alerts/${alertToDelete._id}`);
      setAlertToDelete(null);
      setSuccess('Leakage alert deleted successfully.');
      load();
    } catch (err) {
      setDeleteError(err.response?.data?.error || 'Failed to delete alert.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="page-toolbar">
        {['all', 'open', 'acknowledged', 'investigating', 'verified', 'false_positive', 'resolved'].map((st) => (
          <button
            key={st}
            type="button"
            className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setStatusFilter(st);
              setPage(1);
            }}
            style={{ textTransform: 'capitalize' }}
          >
            {st}
          </button>
        ))}
      </div>

      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="card">
        <div className="card-title">
          <span className="card-title-group">
            <AlertTriangle size={18} color="var(--warning)" /> Incident Queue ({pagination.total})
          </span>
        </div>
        {loading ? (
          <div className="empty-state">Loading alerts...</div>
        ) : alerts.length === 0 ? (
          <div className="empty-state">
            <CheckCircle2 size={26} color="var(--success)" />
            <div>No alerts match the selected status filter.</div>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Incident</th>
                  <th>Pipeline</th>
                  <th>Severity</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((a) => (
                  <tr key={a._id}>
                    <td>
                      <div className="cell-strong">{a.title}</div>
                      <div className="cell-muted">{a.message}</div>
                    </td>
                    <td>{a.pipelineId?.pipelineCode || '—'}</td>
                    <td><StatusBadge value={a.severity} /></td>
                    <td><StatusBadge value={a.status} /></td>
                    <td>{new Date(a.createdAt).toLocaleString()}</td>
                    <td className="col-actions">
                      <div className="table-actions">
                        {a.status === 'open' && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => acknowledge(a._id)}>
                            Acknowledge
                          </button>
                        )}
                        {(a.status === 'open' || a.status === 'acknowledged' || a.status === 'investigating') && (
                          <>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => verifyAlert(a._id)}>
                              Verify
                            </button>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => markFalseAlarm(a._id)}>
                              False Alarm
                            </button>
                          </>
                        )}
                        {a.status === 'verified' && !a.linkedIncident && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => createIncidentFromAlert(a)}>
                            Create Incident
                          </button>
                        )}
                        {a.linkedIncident && (
                          <Link to="/incidents" className="btn btn-secondary btn-sm">
                            {a.linkedIncident.incidentCode}
                          </Link>
                        )}
                        {a.status !== 'resolved' && a.status !== 'false_positive' && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => resolve(a._id)}>
                            Resolve
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={deleting && alertToDelete?._id === a._id}
                          onClick={() => {
                            setDeleteError('');
                            setAlertToDelete(a);
                          }}
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={pagination.limit}
          onPageChange={setPage}
        />
      </div>

      <ConfirmModal
        isOpen={Boolean(alertToDelete)}
        title="Delete Leakage Alert?"
        subjectLabel="Alert"
        subjectName={alertToDelete?.title || ''}
        warningText="This action cannot be undone."
        confirmLabel="Delete Alert"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleting) setAlertToDelete(null);
        }}
      />
    </div>
  );
}
