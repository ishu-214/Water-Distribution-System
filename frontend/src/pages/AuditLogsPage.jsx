import { useCallback, useEffect, useState } from 'react';
import { ScrollText, Search, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';

export default function AuditLogsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(() => {
    const query = new URLSearchParams({ page: String(page), limit: '15' });
    if (moduleFilter) query.set('module', moduleFilter);
    if (search.trim()) query.set('search', search.trim());

    api
      .get(`/audit-logs?${query.toString()}`)
      .then((res) => {
        const items = res.data.data || [];
        const pag = res.data.pagination || { total: items.length, page: 1, limit: 15, totalPages: 1 };
        if (page > pag.totalPages && pag.totalPages >= 1) {
          setPage(pag.totalPages);
          return;
        }
        setLogs(items);
        setPagination(pag);
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load audit logs'));
  }, [page, moduleFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const confirmDeleteAll = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError('');
    setError('');
    setSuccess('');
    try {
      const { data } = await api.delete('/audit-logs');
      setConfirmOpen(false);
      setSuccess(data.message || `Deleted ${data.deletedCount ?? 0} audit log entries.`);
      setPage(1);
      load();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to delete audit logs.';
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

      <div className="card card-spaced">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="aud-search">Search Logs</label>
            <div className="input-with-icon">
              <Search size={15} className="input-icon-left" />
              <input
                id="aud-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search action, module, record ID..."
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="aud-mod">Filter by Module</label>
            <select
              id="aud-mod"
              value={moduleFilter}
              onChange={(e) => {
                setModuleFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Modules</option>
              <option value="auth">Auth</option>
              <option value="users">Users</option>
              <option value="alerts">Alerts</option>
              <option value="incidents">Incidents</option>
              <option value="maintenance">Maintenance</option>
              <option value="complaints">Complaints</option>
              <option value="predictions">Predictions</option>
              <option value="sensors">Sensors</option>
              <option value="audit">Security Audit</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">
          <span className="card-title-group">
            <ScrollText size={18} color="var(--cyan)" /> System Audit Trail ({pagination.total})
          </span>
          {isAdmin && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={pagination.total === 0 || deleting}
              onClick={() => {
                setDeleteError('');
                setConfirmOpen(true);
              }}
            >
              <Trash2 size={14} /> Delete All Logs
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <div className="empty-state">No audit log entries recorded.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>User</th>
                  <th>Role</th>
                  <th>Module</th>
                  <th>Action</th>
                  <th>Record ID</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l._id}>
                    <td>{new Date(l.createdAt).toLocaleString()}</td>
                    <td className="cell-strong">{l.userId?.name || l.userId?.email || 'System'}</td>
                    <td><StatusBadge value={l.userRole || 'anonymous'} /></td>
                    <td>{l.module}</td>
                    <td>{l.action}</td>
                    <td className="cell-muted">{l.recordId || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} limit={pagination.limit} onPageChange={setPage} />
      </div>

      <ConfirmModal
        isOpen={confirmOpen}
        title="Delete All Audit Logs?"
        subjectLabel="Target"
        subjectName={`${pagination.total} audit log entry/entries`}
        warningText="This operation cannot be casually reversed. Regular audit logs will be permanently deleted, while an immutable security audit trace of this deletion will be preserved."
        confirmLabel="Delete All Logs"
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
