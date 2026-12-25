import { useCallback, useEffect, useState } from 'react';
import { Activity, Battery, CheckCircle2, Download, Plus, Radio, Upload, WifiOff } from 'lucide-react';
import api from '../api/client';
import { useDataSync } from '../hooks/useDataSync';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';

function parseCsvText(text) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? '';
    });
    return obj;
  });
}

export default function SensorHealthPage() {
  const [summary, setSummary] = useState({
    total: 0,
    online: 0,
    offline: 0,
    warning: 0,
    critical: 0,
    maintenanceRequired: 0,
    availabilityPercent: 0,
  });
  const [sensors, setSensors] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [form, setForm] = useState({ sensorCode: '', name: '', pipelineId: '', batteryLevel: 95 });
  const [csvPreview, setCsvPreview] = useState([]);
  const [importResult, setImportResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(() => {
    Promise.all([api.get('/sensors/health-summary'), api.get('/pipelines?limit=100')])
      .then(([sRes, pRes]) => {
        setSummary(sRes.data.summary);
        setSensors(sRes.data.sensors);
        setPipelines(pRes.data);
        if (pRes.data[0]) {
          setForm((prev) => (prev.pipelineId ? prev : { ...prev, pipelineId: pRes.data[0]._id }));
        }
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load sensor health'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useDataSync(load);

  const handleCreateSensor = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.post('/sensors', { ...form, batteryLevel: Number(form.batteryLevel) });
      setForm((prev) => ({ ...prev, sensorCode: '', name: '' }));
      setSuccess('Sensor registered successfully.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to register sensor');
    }
  };

  const handleStatusUpdate = async (id, status) => {
    setError('');
    try {
      await api.put(`/sensors/${id}`, {
        status,
        connectivity: status === 'offline' ? 'disconnected' : 'connected',
        maintenanceRequired: status === 'warning' || status === 'critical' || status === 'offline',
      });
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update sensor status');
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setImportResult(null);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCsvText(String(reader.result || ''));
      setCsvPreview(parsed);
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (csvPreview.length === 0) return;
    setError('');
    setSuccess('');
    try {
      const { data } = await api.post('/sensors/import-csv', { rows: csvPreview });
      setImportResult(data);
      setSuccess(`CSV Import complete (${data.batchId}): ${data.importedCount} imported, ${data.failedCount} failed.`);
      setCsvPreview([]);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'CSV import failed');
    }
  };

  const downloadErrorCsv = () => {
    if (!importResult?.errors?.length) return;
    const rows = ['row,reason,sensorId'];
    importResult.errors.forEach((e) => {
      rows.push(`${e.row},"${e.reason.replace(/"/g, '""')}",${e.raw?.sensorId || ''}`);
    });
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `csv-import-errors-${importResult.batchId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="grid-4">
        <StatCard label="Registered Sensors" value={summary.total} subtext={`${summary.availabilityPercent}% availability`} icon={Radio} color="#06B6D4" />
        <StatCard label="Online Sensors" value={summary.online} subtext="Healthy telemetry" icon={CheckCircle2} color="#10B981" />
        <StatCard label="Warning / Critical" value={summary.warning + summary.critical} subtext={`${summary.maintenanceRequired} need maintenance`} icon={Activity} color="#F59E0B" />
        <StatCard label="Offline Sensors" value={summary.offline} subtext="Disconnected" icon={WifiOff} color="#EF4444" />
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span className="card-title-group">
              <Plus size={17} color="var(--cyan)" /> Register IoT Sensor
            </span>
          </div>
          <form onSubmit={handleCreateSensor} className="form-grid">
            <div className="field">
              <label htmlFor="s-code">Sensor Code</label>
              <input id="s-code" required value={form.sensorCode} onChange={(e) => setForm({ ...form, sensorCode: e.target.value })} placeholder="SENS-11" />
            </div>
            <div className="field">
              <label htmlFor="s-name">Sensor Name</label>
              <input id="s-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="North Trunk Acoustic Node" />
            </div>
            <div className="field">
              <label htmlFor="s-pipe">Pipeline</label>
              <select id="s-pipe" required value={form.pipelineId} onChange={(e) => setForm({ ...form, pipelineId: e.target.value })}>
                {pipelines.map((p) => (
                  <option key={p._id} value={p._id}>{p.pipelineCode} — {p.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="s-batt">Battery (%)</label>
              <input id="s-batt" type="number" min="0" max="100" value={form.batteryLevel} onChange={(e) => setForm({ ...form, batteryLevel: e.target.value })} />
            </div>
            <div className="field field-end">
              <button className="btn btn-primary" type="submit">Register Sensor</button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-title">
            <span className="card-title-group">
              <Upload size={17} color="var(--primary)" /> CSV Sensor Data Import
            </span>
          </div>
          <p className="cell-muted" style={{ marginBottom: '0.75rem' }}>
            Expected columns: <code>sensorId,pressureBar,flowRateLps,acousticDb,temperatureC,turbidityNtu,recordedAt</code>
          </p>
          <div className="header-actions" style={{ marginBottom: '0.75rem' }}>
            <input type="file" accept=".csv,text/csv" onChange={handleFileChange} aria-label="Upload CSV sensor data" />
            {csvPreview.length > 0 && (
              <button type="button" className="btn btn-primary btn-sm" onClick={handleImportCsv}>
                Import {csvPreview.length} Row(s)
              </button>
            )}
            {importResult?.errors?.length > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={downloadErrorCsv}>
                <Download size={14} /> Error Report ({importResult.failedCount})
              </button>
            )}
          </div>
          {csvPreview.length > 0 && (
            <div className="cell-muted">
              Previewing {csvPreview.length} parsed row(s). First sensor: <strong>{csvPreview[0].sensorId || '(missing)'}</strong>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Sensor Health Inventory ({sensors.length})</div>
        {loading ? (
          <div className="empty-state">Loading sensor health...</div>
        ) : sensors.length === 0 ? (
          <div className="empty-state">No sensors registered yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sensor Code</th>
                  <th>Pipeline</th>
                  <th>Source</th>
                  <th>Battery</th>
                  <th>Connectivity</th>
                  <th>Status</th>
                  <th>Last Communication</th>
                  <th className="col-actions">Health Controls</th>
                </tr>
              </thead>
              <tbody>
                {sensors.map((s) => (
                  <tr key={s._id}>
                    <td className="cell-strong">{s.sensorCode}</td>
                    <td>{s.pipelineId?.pipelineCode || '—'}</td>
                    <td><StatusBadge value={s.isDemoData ? 'demo' : s.source} /></td>
                    <td>
                      <span className="card-title-group">
                        <Battery size={14} color="var(--cyan)" /> {s.batteryLevel}%
                      </span>
                    </td>
                    <td>{s.connectivity}</td>
                    <td><StatusBadge value={s.status} /></td>
                    <td>{new Date(s.lastCommunicationAt || s.updatedAt).toLocaleString()}</td>
                    <td className="col-actions">
                      <div className="table-actions">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleStatusUpdate(s._id, 'online')}>Online</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleStatusUpdate(s._id, 'warning')}>Warn</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleStatusUpdate(s._id, 'offline')}>Offline</button>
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
