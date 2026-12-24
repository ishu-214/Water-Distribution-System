import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';

export default function AlertsPage() {
  const [alerts, setAlerts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api
      .get('/alerts')
      .then((res) => setAlerts(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load leakage alerts'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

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

  const filtered = alerts.filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter));

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Leakage Alerts Console</h1>
          <p className="page-subtitle">Real-time anomaly notifications triggered by ML leakage predictions</p>
        </div>
        <div className="header-actions">
          {['all', 'open', 'acknowledged', 'resolved'].map((st) => (
            <button
              key={st}
              type="button"
              className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setStatusFilter(st)}
              style={{ textTransform: 'capitalize' }}
            >
              {st}
            </button>
          ))}
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        <div className="card-title">
          <span className="card-title-group">
            <AlertTriangle size={18} color="var(--warning)" /> Incident Queue ({filtered.length})
          </span>
        </div>
        {loading ? (
          <div className="empty-state">Loading alerts...</div>
        ) : filtered.length === 0 ? (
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
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a._id}>
                    <td>
                      <div className="cell-strong">{a.title}</div>
                      <div className="cell-muted">{a.message}</div>
                    </td>
                    <td>{a.pipelineId?.pipelineCode || '—'}</td>
                    <td><StatusBadge value={a.severity} /></td>
                    <td><StatusBadge value={a.status} /></td>
                    <td>{new Date(a.createdAt).toLocaleString()}</td>
                    <td>
                      <div className="header-actions">
                        {a.status === 'open' && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => acknowledge(a._id)}>
                            Acknowledge
                          </button>
                        )}
                        {a.status !== 'resolved' && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => resolve(a._id)}>
                            Resolve
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
