import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Play, Square, Trash2, Zap } from 'lucide-react';
import api from '../api/client';
import ConfirmModal from './ConfirmModal';
import StatusBadge from './StatusBadge';

export default function LiveDemoPanel({ pipelines = [], onSimulated }) {
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pipelineId, setPipelineId] = useState('');
  const [scenario, setScenario] = useState('auto');
  const [intervalMs, setIntervalMs] = useState(4000);
  const [activity, setActivity] = useState([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingDemo, setClearingDemo] = useState(false);
  const [clearError, setClearError] = useState('');
  const timerRef = useRef(null);

  const loadActivity = useCallback(() => {
    api
      .get('/demo/activity?limit=6')
      .then((res) => setActivity(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const runSingleStep = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/demo/simulate', {
        pipelineId: pipelineId || undefined,
        scenario,
      });
      loadActivity();
      if (onSimulated) onSimulated();
    } catch (err) {
      setError(err.response?.data?.error || 'Simulation failed. Ensure Flask ML service is running.');
      setRunning(false);
    } finally {
      setBusy(false);
    }
  }, [busy, pipelineId, scenario, loadActivity, onSimulated]);

  useEffect(() => {
    if (!running) {
      if (timerRef.current) clearInterval(timerRef.current);
      return undefined;
    }
    timerRef.current = setInterval(() => {
      runSingleStep();
    }, intervalMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [running, intervalMs, runSingleStep]);

  const handleDeleteAllDemo = async () => {
    if (clearingDemo) return;
    setClearingDemo(true);
    setClearError('');
    setError('');
    setSuccess('');
    try {
      setRunning(false);
      const { data } = await api.delete('/demo');
      const d = data.deleted || {};
      setConfirmClearOpen(false);
      setSuccess(
        `Demo data deleted successfully. Removed — Zones: ${d.zones ?? 0}, Pipelines: ${d.pipelines ?? 0}, Readings: ${d.readings ?? 0}, Predictions: ${d.predictions ?? 0}, Alerts: ${d.alerts ?? 0}, Reports: ${d.reports ?? 0}.`
      );
      loadActivity();
      if (onSimulated) onSimulated();
    } catch (err) {
      setClearError(err.response?.data?.error || 'Failed to delete demo data.');
    } finally {
      setClearingDemo(false);
    }
  };

  return (
    <section className="card card-spaced" aria-label="Live Demo Mode">
      <div className="card-title">
        <span className="card-title-group">
          <Activity size={18} color="var(--cyan)" /> Live Demo Mode — Real-Time Telemetry & ML Simulation
        </span>
        <div className="header-actions">
          <span className={`badge ${running ? 'badge-success' : 'badge-muted'}`}>
            <span className={`live-dot${running ? '' : ' offline'}`} />
            {running ? 'Simulation Running' : 'Idle'}
          </span>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={running || clearingDemo}
            onClick={() => {
              setClearError('');
              setConfirmClearOpen(true);
            }}
          >
            <Trash2 size={14} /> Delete All Demo Data
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="form-grid" style={{ marginBottom: '1.1rem' }}>
        <div className="field">
          <label htmlFor="demo-pipeline">Target Pipeline</label>
          <select
            id="demo-pipeline"
            value={pipelineId}
            onChange={(e) => setPipelineId(e.target.value)}
            disabled={running}
          >
            <option value="">All Pipelines (Rotate)</option>
            {pipelines.map((p) => (
              <option key={p._id} value={p._id}>
                {p.pipelineCode} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="demo-scenario">Demo Scenario</label>
          <select
            id="demo-scenario"
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            disabled={running}
          >
            <option value="auto">Auto (Mixed Normal & Leakage)</option>
            <option value="normal">Scenario A: Normal Operation</option>
            <option value="leakage">Scenario B: Potential Leakage</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="demo-interval">Interval</label>
          <select
            id="demo-interval"
            value={intervalMs}
            onChange={(e) => setIntervalMs(Number(e.target.value))}
            disabled={running}
          >
            <option value={3000}>Every 3 seconds</option>
            <option value={4000}>Every 4 seconds</option>
            <option value={8000}>Every 8 seconds</option>
          </select>
        </div>

        <div className="field field-end">
          <div className="header-actions">
            {!running ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={pipelines.length === 0}
                onClick={() => {
                  setRunning(true);
                  runSingleStep();
                }}
              >
                <Play size={15} /> Start Demo Simulation
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setRunning(false)}
              >
                <Square size={15} /> Stop Demo Simulation
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || pipelines.length === 0}
              onClick={runSingleStep}
            >
              <Zap size={15} /> {busy ? 'Sending...' : 'Generate Single Reading'}
            </button>
          </div>
        </div>
      </div>

      {activity.length === 0 ? (
        <div className="empty-state" style={{ padding: '1.25rem' }}>
          Click Start Demo Simulation or Generate Single Reading to stream telemetry through the Flask Random Forest model.
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Pipeline</th>
                <th>Sensor</th>
                <th>Pressure / Flow / Acoustic</th>
                <th>ML Result</th>
                <th>Probability</th>
                <th>Severity</th>
              </tr>
            </thead>
            <tbody>
              {activity.map((item) => (
                <tr key={item._id}>
                  <td>{new Date(item.predictedAt).toLocaleTimeString()}</td>
                  <td className="cell-strong">{item.pipelineId?.pipelineCode || '—'}</td>
                  <td>{item.sensorReadingId?.sensorId || '—'}</td>
                  <td>
                    {item.sensorReadingId
                      ? `${item.sensorReadingId.pressureBar} bar · ${item.sensorReadingId.flowRateLps} L/s · ${item.sensorReadingId.acousticDb} dB`
                      : '—'}
                  </td>
                  <td>{item.leakDetected ? `Leak (${item.leakageType.replace(/_/g, ' ')})` : 'Normal'}</td>
                  <td>{Math.round(item.leakProbability * 100)}%</td>
                  <td><StatusBadge value={item.severity} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmClearOpen}
        title="Delete All Demo Data?"
        subjectLabel="Scope"
        subjectName="All system-generated demo Zones, Pipelines, Sensor Readings, ML Predictions, Leakage Alerts, and Demo Reports"
        warningText="This action will permanently delete all system-generated demo records from the application. Genuine user-created records and accounts will not be affected."
        confirmLabel="Delete All Demo Data"
        loading={clearingDemo}
        error={clearError}
        onConfirm={handleDeleteAllDemo}
        onCancel={() => {
          if (!clearingDemo) setConfirmClearOpen(false);
        }}
      />
    </section>
  );
}
