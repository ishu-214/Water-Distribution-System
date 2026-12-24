import { useCallback, useEffect, useState } from 'react';
import { BrainCircuit, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useDataSync } from '../hooks/useDataSync';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';

export default function PredictionsPage() {
  const [predictions, setPredictions] = useState([]);
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [predToDelete, setPredToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchPredictions = useCallback(() => {
    const query = new URLSearchParams({ page: String(page), limit: '10' });
    if (filter === 'leaks') query.set('leakDetected', 'true');
    if (filter === 'normal') query.set('leakDetected', 'false');

    api
      .get(`/predictions?${query.toString()}`)
      .then((res) => {
        const items = res.data.data || [];
        const pag = res.data.pagination || { total: items.length, page: 1, limit: 10, totalPages: 1 };
        if (page > pag.totalPages && pag.totalPages >= 1) {
          setPage(pag.totalPages);
          return;
        }
        setPredictions(items);
        setPagination(pag);
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load predictions'))
      .finally(() => setLoading(false));
  }, [page, filter]);

  useEffect(() => {
    fetchPredictions();
  }, [fetchPredictions]);

  useDataSync(fetchPredictions);

  const confirmDelete = async () => {
    if (!predToDelete || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/predictions/${predToDelete._id}`);
      setPredToDelete(null);
      setSuccess('Prediction record deleted successfully.');
      fetchPredictions();
    } catch (err) {
      setDeleteError(err.response?.data?.error || 'Failed to delete prediction record.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">ML Leakage Predictions</h1>
          <p className="page-subtitle">Historical Scikit-learn detection records and probability scores</p>
        </div>
        <div className="header-actions">
          {['all', 'leaks', 'normal'].map((key) => (
            <button
              key={key}
              type="button"
              className={`btn btn-sm ${filter === key ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
            >
              {key === 'all' ? 'All Records' : key === 'leaks' ? 'Leaks Only' : 'Normal Only'}
            </button>
          ))}
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="card">
        <div className="card-title">
          <span className="card-title-group">
            <BrainCircuit size={18} color="var(--cyan)" /> Detection History ({pagination.total})
          </span>
        </div>
        {loading ? (
          <div className="empty-state">Loading ML predictions...</div>
        ) : predictions.length === 0 ? (
          <div className="empty-state">No ML prediction records match the selected filter.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pipeline</th>
                  <th>Zone</th>
                  <th>Status</th>
                  <th>Probability</th>
                  <th>Leakage Type</th>
                  <th>Severity</th>
                  <th>Est. Loss</th>
                  <th>Model</th>
                  <th>Predicted At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {predictions.map((p) => {
                  const pct = Math.round(p.leakProbability * 100);
                  return (
                    <tr key={p._id}>
                      <td className="cell-strong">{p.pipelineId?.pipelineCode || '—'}</td>
                      <td>{p.zoneId?.name || '—'}</td>
                      <td>{p.leakDetected ? 'Leak Detected' : 'Normal'}</td>
                      <td>
                        <div className="card-title-group" style={{ minWidth: 110 }}>
                          <div className="progress-track" style={{ height: 6 }}>
                            <div
                              className="progress-fill"
                              style={{
                                width: `${pct}%`,
                                background: pct >= 75 ? 'var(--danger)' : pct >= 50 ? 'var(--warning)' : 'var(--success)',
                              }}
                            />
                          </div>
                          <span>{pct}%</span>
                        </div>
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>{p.leakageType.replace(/_/g, ' ')}</td>
                      <td><StatusBadge value={p.severity} /></td>
                      <td>{p.estimatedLossLph} L/h</td>
                      <td>{p.modelName}</td>
                      <td>{new Date(p.predictedAt).toLocaleString()}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={deleting && predToDelete?._id === p._id}
                          onClick={() => {
                            setDeleteError('');
                            setPredToDelete(p);
                          }}
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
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
        isOpen={Boolean(predToDelete)}
        title="Delete ML Prediction?"
        subjectLabel="Prediction"
        subjectName={predToDelete ? `${predToDelete.pipelineId?.pipelineCode || 'Pipeline'} — ${Math.round(predToDelete.leakProbability * 100)}%` : ''}
        warningText="This action cannot be undone."
        confirmLabel="Delete Prediction"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleting) setPredToDelete(null);
        }}
      />
    </div>
  );
}
