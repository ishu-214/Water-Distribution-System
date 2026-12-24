import { useEffect, useState } from 'react';
import { BrainCircuit } from 'lucide-react';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';

export default function PredictionsPage() {
  const [predictions, setPredictions] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .get('/predictions')
      .then((res) => setPredictions(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load predictions'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = predictions.filter((p) => {
    if (filter === 'leaks') return p.leakDetected;
    if (filter === 'normal') return !p.leakDetected;
    return true;
  });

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
              onClick={() => setFilter(key)}
            >
              {key === 'all' ? 'All Records' : key === 'leaks' ? 'Leaks Only' : 'Normal Only'}
            </button>
          ))}
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="card">
        <div className="card-title">
          <span className="card-title-group">
            <BrainCircuit size={18} color="var(--cyan)" /> Detection History ({filtered.length})
          </span>
        </div>
        {loading ? (
          <div className="empty-state">Loading ML predictions...</div>
        ) : filtered.length === 0 ? (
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
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
