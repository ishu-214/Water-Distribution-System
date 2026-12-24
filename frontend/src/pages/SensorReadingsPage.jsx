import { useCallback, useEffect, useState } from 'react';
import { Activity, BrainCircuit, Droplets, Gauge, Radio, Trash2, Waves } from 'lucide-react';
import api from '../api/client';
import { useDataSync } from '../hooks/useDataSync';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';

export default function SensorReadingsPage() {
  const [readings, setReadings] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [form, setForm] = useState({
    pipelineId: '',
    sensorId: 'SENS-01',
    pressureBar: 2.1,
    flowRateLps: 74.0,
    acousticDb: 82.0,
    temperatureC: 21.5,
    turbidityNtu: 1.6,
  });
  const [latestAnalysis, setLatestAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [readingToDelete, setReadingToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = useCallback(async () => {
    try {
      const [rRes, pRes] = await Promise.all([
        api.get(`/sensor-readings?page=${page}&limit=10`),
        api.get('/pipelines?limit=100'),
      ]);
      const items = rRes.data.data || [];
      const pag = rRes.data.pagination || { total: items.length, page: 1, limit: 10, totalPages: 1 };
      if (page > pag.totalPages && pag.totalPages >= 1) {
        setPage(pag.totalPages);
        return;
      }
      setReadings(items);
      setPagination(pag);
      setPipelines(pRes.data);
      if (pRes.data[0]) {
        setForm((prev) => (prev.pipelineId ? prev : { ...prev, pipelineId: pRes.data[0]._id }));
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load sensor readings');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  useDataSync(load);

  const handleAnalyze = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/sensor-readings/analyze', {
        ...form,
        pressureBar: Number(form.pressureBar),
        flowRateLps: Number(form.flowRateLps),
        acousticDb: Number(form.acousticDb),
        temperatureC: Number(form.temperatureC),
        turbidityNtu: Number(form.turbidityNtu),
      });
      setLatestAnalysis(data);
      setPage(1);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to ingest and analyze reading');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!readingToDelete || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/sensor-readings/${readingToDelete._id}`);
      setReadingToDelete(null);
      setSuccess(`Sensor reading "${readingToDelete.sensorId}" deleted successfully.`);
      load();
    } catch (err) {
      setDeleteError(err.response?.data?.error || 'Failed to delete sensor reading.');
    } finally {
      setDeleting(false);
    }
  };

  const sensorMap = new Map();
  for (const r of readings) {
    if (!sensorMap.has(r.sensorId)) sensorMap.set(r.sensorId, r);
  }
  const activeSensors = Array.from(sensorMap.values());

  const avgPressure = readings.length
    ? (readings.reduce((s, r) => s + r.pressureBar, 0) / readings.length).toFixed(2)
    : '0.00';
  const avgFlow = readings.length
    ? (readings.reduce((s, r) => s + r.flowRateLps, 0) / readings.length).toFixed(1)
    : '0.0';
  const avgAcoustic = readings.length
    ? (readings.reduce((s, r) => s + r.acousticDb, 0) / readings.length).toFixed(1)
    : '0.0';

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Sensor Management & ML Leakage Detection</h1>
          <p className="page-subtitle">
            Monitor pressure, flow-rate, acoustic, and turbidity sensors and run Scikit-learn inference
          </p>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="grid-4">
        <StatCard label="Connected Sensors" value={activeSensors.length} subtext={`${pagination.total} total readings`} icon={Radio} color="#06B6D4" />
        <StatCard label="Avg Pressure" value={`${avgPressure} bar`} subtext="Page mean" icon={Gauge} color="#3B82F6" />
        <StatCard label="Avg Flow Rate" value={`${avgFlow} L/s`} subtext="Hydraulic throughput" icon={Waves} color="#10B981" />
        <StatCard label="Avg Acoustic" value={`${avgAcoustic} dB`} subtext="Pipe vibration noise" icon={Activity} color="#F59E0B" />
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span className="card-title-group">
              <BrainCircuit size={18} color="var(--cyan)" /> Telemetry Submission & ML Inference
            </span>
          </div>
          <form onSubmit={handleAnalyze} className="form-grid">
            <div className="field">
              <label htmlFor="sens-pipe">Target Pipeline</label>
              <select id="sens-pipe" required value={form.pipelineId} onChange={(e) => setForm({ ...form, pipelineId: e.target.value })}>
                {pipelines.length === 0 && <option value="">No pipelines available</option>}
                {pipelines.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.pipelineCode} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="sens-id">Sensor ID</label>
              <input id="sens-id" required value={form.sensorId} onChange={(e) => setForm({ ...form, sensorId: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="sens-pressure">Pressure (bar)</label>
              <input id="sens-pressure" type="number" step="0.01" required value={form.pressureBar} onChange={(e) => setForm({ ...form, pressureBar: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="sens-flow">Flow Rate (L/s)</label>
              <input id="sens-flow" type="number" step="0.1" required value={form.flowRateLps} onChange={(e) => setForm({ ...form, flowRateLps: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="sens-acoustic">Acoustic (dB)</label>
              <input id="sens-acoustic" type="number" step="0.1" required value={form.acousticDb} onChange={(e) => setForm({ ...form, acousticDb: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="sens-turb">Turbidity (NTU)</label>
              <input id="sens-turb" type="number" step="0.1" required value={form.turbidityNtu} onChange={(e) => setForm({ ...form, turbidityNtu: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="sens-temp">Temperature (°C)</label>
              <input id="sens-temp" type="number" step="0.1" required value={form.temperatureC} onChange={(e) => setForm({ ...form, temperatureC: e.target.value })} />
            </div>
            <div className="field field-end">
              <button className="btn btn-primary" type="submit" disabled={submitting || !form.pipelineId}>
                {submitting ? 'Running Scikit-learn...' : 'Submit & Analyze'}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-title">ML Prediction Result</div>
          {!latestAnalysis ? (
            <div className="empty-state">
              <Droplets size={26} color="var(--cyan)" />
              <div>Submit sensor telemetry to view real-time Scikit-learn leakage prediction.</div>
            </div>
          ) : (
            (() => {
              const p = latestAnalysis.prediction;
              const probPct = Math.round(p.leakProbability * 100);
              const statusLabel = !p.leakDetected
                ? 'Normal'
                : p.severity === 'critical' || p.severity === 'high'
                  ? 'Critical'
                  : 'Warning';
              const statusBadge = statusLabel === 'Normal' ? 'normal' : statusLabel === 'Critical' ? 'critical' : 'warning';
              const barColor = statusLabel === 'Normal' ? 'var(--success)' : statusLabel === 'Critical' ? 'var(--danger)' : 'var(--warning)';

              return (
                <div className="pipeline-health-list">
                  <div className="stat-card-top">
                    <div>
                      <div className="metric-tile-label">Detection Classification</div>
                      <div className="cell-strong" style={{ fontSize: '1.25rem', marginTop: '0.15rem' }}>
                        {p.leakDetected ? `Leakage Detected (${p.leakageType.replace(/_/g, ' ')})` : 'Normal Operation'}
                      </div>
                    </div>
                    <StatusBadge value={statusBadge} />
                  </div>

                  <div>
                    <div className="pipeline-health-header">
                      <span>Leakage Probability</span>
                      <strong>{probPct}%</strong>
                    </div>
                    <div className="progress-track" style={{ height: 10 }}>
                      <div className="progress-fill" style={{ width: `${probPct}%`, background: barColor }} />
                    </div>
                  </div>

                  <div className="grid-2-compact">
                    <div className="metric-tile">
                      <div className="metric-tile-label">Estimated Loss</div>
                      <div className="metric-tile-value">{p.estimatedLossLph} L/h</div>
                    </div>
                    <div className="metric-tile">
                      <div className="metric-tile-label">Model</div>
                      <div className="metric-tile-value" style={{ fontSize: '0.92rem' }}>
                        {p.modelName} v{p.modelVersion}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Historical Telemetry Log ({pagination.total})</div>
        {loading ? (
          <div className="empty-state">Loading telemetry log...</div>
        ) : readings.length === 0 ? (
          <div className="empty-state">No sensor readings recorded.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sensor ID</th>
                  <th>Pipeline</th>
                  <th>Pressure</th>
                  <th>Flow Rate</th>
                  <th>Acoustic</th>
                  <th>Turbidity</th>
                  <th>Recorded At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {readings.map((r) => (
                  <tr key={r._id}>
                    <td className="cell-strong">{r.sensorId}</td>
                    <td>{r.pipelineId?.pipelineCode || '—'}</td>
                    <td>{r.pressureBar} bar</td>
                    <td>{r.flowRateLps} L/s</td>
                    <td>{r.acousticDb} dB</td>
                    <td>{r.turbidityNtu} NTU</td>
                    <td>{new Date(r.recordedAt).toLocaleString()}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={deleting && readingToDelete?._id === r._id}
                        onClick={() => {
                          setDeleteError('');
                          setReadingToDelete(r);
                        }}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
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
        isOpen={Boolean(readingToDelete)}
        title="Delete Sensor Reading?"
        subjectLabel="Sensor Reading"
        subjectName={readingToDelete ? `${readingToDelete.sensorId} (${readingToDelete.pressureBar} bar)` : ''}
        warningText="This action cannot be undone."
        confirmLabel="Delete Reading"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleting) setReadingToDelete(null);
        }}
      />
    </div>
  );
}
