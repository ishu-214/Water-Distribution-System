import { useCallback, useEffect, useState } from 'react';
import { BrainCircuit, Eye, RefreshCw, Trash2, X } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDataSync } from '../hooks/useDataSync';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';

export default function PredictionsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [predictions, setPredictions] = useState([]);
  const [evaluation, setEvaluation] = useState(null);
  const [retraining, setRetraining] = useState(false);
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [predToDelete, setPredToDelete] = useState(null);
  const [selectedPred, setSelectedPred] = useState(null);
  const [recordingOutcome, setRecordingOutcome] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchPredictions = useCallback(() => {
    const query = new URLSearchParams({ page: String(page), limit: '10' });
    if (filter === 'leaks') query.set('leakDetected', 'true');
    if (filter === 'normal') query.set('leakDetected', 'false');

    Promise.all([
      api.get(`/predictions?${query.toString()}`),
      api.get('/predictions/evaluation'),
    ])
      .then(([res, evalRes]) => {
        const items = res.data.data || [];
        const pag = res.data.pagination || { total: items.length, page: 1, limit: 10, totalPages: 1 };
        if (page > pag.totalPages && pag.totalPages >= 1) {
          setPage(pag.totalPages);
          return;
        }
        setPredictions(items);
        setPagination(pag);
        setEvaluation(evalRes.data);
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load predictions'))
      .finally(() => setLoading(false));
  }, [page, filter]);

  const handleRetrain = async () => {
    setRetraining(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await api.post('/predictions/retrain');
      setSuccess(`Model retrained: ${JSON.stringify(data.metrics)}`);
      fetchPredictions();
    } catch (err) {
      setError(err.response?.data?.error || 'Model retraining failed');
    } finally {
      setRetraining(false);
    }
  };

  useEffect(() => {
    fetchPredictions();
  }, [fetchPredictions]);

  useDataSync(fetchPredictions);

  const handleRecordOutcome = async (predId, actualOutcome) => {
    setRecordingOutcome(true);
    setError('');
    setSuccess('');
    try {
      const { data } = await api.patch(`/predictions/${predId}/outcome`, { actualOutcome });
      setSelectedPred(data);
      setSuccess(`Recorded field outcome: ${actualOutcome.replace(/_/g, ' ')}.`);
      fetchPredictions();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to record field outcome');
    } finally {
      setRecordingOutcome(false);
    }
  };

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
      <div className="page-toolbar">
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

      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      {evaluation && (
        <div className="card card-spaced">
          <div className="card-title">
            <span>ML Model Monitoring & Labelled Evaluation</span>
            {isAdmin && (
              <button type="button" className="btn btn-secondary btn-sm" disabled={retraining} onClick={handleRetrain}>
                <RefreshCw size={14} /> {retraining ? 'Retraining...' : 'Retrain Model'}
              </button>
            )}
          </div>
          <div className="grid-4" style={{ marginBottom: 0 }}>
            <div className="metric-tile">
              <div className="metric-tile-label">Model Version</div>
              <div className="metric-tile-value" style={{ fontSize: '0.92rem' }}>
                {evaluation.mlService?.model_name || 'RandomForestClassifier'} v{evaluation.mlService?.model_version || '1.0.0'}
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Total / Leak Predictions</div>
              <div className="metric-tile-value">{evaluation.totalPredictions} ({evaluation.leakPredictions} leaks)</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Labelled Outcomes (TP / FP)</div>
              <div className="metric-tile-value">
                {evaluation.labelledOutcomes.truePositives} / {evaluation.labelledOutcomes.falsePositives}
              </div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Observed Precision</div>
              <div className="metric-tile-value">
                {evaluation.labelledOutcomes.sufficientData
                  ? `${Math.round(evaluation.labelledOutcomes.precision * 100)}%`
                  : 'Insufficient labelled data'}
              </div>
            </div>
          </div>
        </div>
      )}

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
                      <td className="col-actions">
                        <div className="table-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setSelectedPred(p)}
                          >
                            <Eye size={14} /> Details
                          </button>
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
                        </div>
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

      {selectedPred && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedPred(null)}>
          <div className="card modal-card" style={{ maxWidth: 540, borderColor: 'var(--border)' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">Prediction Traceability Details</div>
              <button type="button" className="sidebar-toggle-btn" onClick={() => setSelectedPred(null)} aria-label="Close details">
                <X size={16} />
              </button>
            </div>
            <div className="grid-2-compact" style={{ marginBottom: '1rem' }}>
              <div className="metric-tile">
                <div className="metric-tile-label">Prediction ID</div>
                <div className="metric-tile-value" style={{ fontSize: '0.82rem' }}>{selectedPred._id}</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Sensor ID</div>
                <div className="metric-tile-value">{selectedPred.sensorReadingId?.sensorId || '—'}</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Pipeline / Zone</div>
                <div className="metric-tile-value" style={{ fontSize: '0.86rem' }}>
                  {selectedPred.pipelineId?.pipelineCode || '—'} &middot; {selectedPred.zoneId?.name || '—'}
                </div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Model & Version</div>
                <div className="metric-tile-value" style={{ fontSize: '0.86rem' }}>
                  {selectedPred.modelName} v{selectedPred.modelVersion}
                </div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Confidence / Probability</div>
                <div className="metric-tile-value">{Math.round(selectedPred.leakProbability * 100)}% ({selectedPred.severity})</div>
              </div>
              <div className="metric-tile">
                <div className="metric-tile-label">Timestamp</div>
                <div className="metric-tile-value" style={{ fontSize: '0.82rem' }}>
                  {new Date(selectedPred.predictedAt).toLocaleString()}
                </div>
              </div>
            </div>
            {selectedPred.featureSnapshot && (
              <div className="metric-tile" style={{ marginBottom: '1rem' }}>
                <div className="metric-tile-label">Input Sensor Features Used</div>
                <pre style={{ fontSize: '0.78rem', color: 'var(--text)', marginTop: '0.4rem', overflowX: 'auto' }}>
                  {JSON.stringify(selectedPred.featureSnapshot, null, 2)}
                </pre>
              </div>
            )}
            <div className="metric-tile">
              <div className="metric-tile-label">
                Actual Field Outcome: {(selectedPred.actualOutcome || 'pending').replace(/_/g, ' ')}
              </div>
              {['admin', 'operator', 'engineer'].includes(user?.role) && (
                <div className="header-actions" style={{ marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={recordingOutcome}
                    onClick={() => handleRecordOutcome(selectedPred._id, 'confirmed_leak')}
                  >
                    Confirm Physical Leak
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={recordingOutcome}
                    onClick={() => handleRecordOutcome(selectedPred._id, 'false_alarm')}
                  >
                    Mark False Alarm
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
