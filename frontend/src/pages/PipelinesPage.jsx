import { useEffect, useState } from 'react';
import { GitBranch, MapPin, Plus, Trash2 } from 'lucide-react';
import api from '../api/client';
import ConfirmModal from '../components/ConfirmModal';
import StatusBadge from '../components/StatusBadge';

const INITIAL_FORM = {
  pipelineCode: '',
  name: '',
  zoneId: '',
  material: 'ductile_iron',
  diameterMm: 300,
  lengthMeters: 1200,
  installYear: 2015,
  maxPressureBar: 6.0,
};

function formatDeleteError(err) {
  if (!err.response) {
    return 'Network connection error. Please verify the backend server is running.';
  }
  const status = err.response.status;
  const serverMsg = err.response.data?.error;
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to delete this pipeline.';
  if (status === 404) return 'Pipeline not found or already deleted.';
  if (status === 400) return serverMsg || 'Invalid pipeline ID.';
  if (status >= 500) return 'Server error while deleting pipeline. Please try again.';
  return serverMsg || 'Failed to delete pipeline.';
}

export default function PipelinesPage() {
  const [pipelines, setPipelines] = useState([]);
  const [zones, setZones] = useState([]);
  const [readings, setReadings] = useState([]);
  const [selectedPipe, setSelectedPipe] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pipeToDelete, setPipeToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [pRes, zRes, rRes] = await Promise.all([
        api.get('/pipelines'),
        api.get('/zones'),
        api.get('/sensor-readings?limit=100'),
      ]);
      setPipelines(pRes.data);
      setZones(zRes.data);
      setReadings(rRes.data);
      if (!form.zoneId && zRes.data[0]) {
        setForm((prev) => ({ ...prev, zoneId: zRes.data[0]._id }));
      }
      if (!selectedPipe && pRes.data[0]) {
        setSelectedPipe(pRes.data[0]);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load pipelines');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.post('/pipelines', {
        ...form,
        diameterMm: Number(form.diameterMm),
        lengthMeters: Number(form.lengthMeters),
        installYear: Number(form.installYear),
        maxPressureBar: Number(form.maxPressureBar),
      });
      setForm({ ...INITIAL_FORM, zoneId: zones[0]?._id || '' });
      setSuccess('Pipeline registered successfully.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create pipeline');
    }
  };

  const openDeleteModal = (pipeline) => {
    setError('');
    setSuccess('');
    setDeleteError('');
    setPipeToDelete(pipeline);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteError('');
    setPipeToDelete(null);
  };

  const confirmDelete = async () => {
    if (!pipeToDelete || deleting) return;
    if (!pipeToDelete._id) {
      setDeleteError('Invalid pipeline ID.');
      return;
    }

    setDeleting(true);
    setDeleteError('');

    try {
      await api.delete(`/pipelines/${pipeToDelete._id}`);
      const deletedId = pipeToDelete._id;
      const deletedLabel = `${pipeToDelete.pipelineCode} — ${pipeToDelete.name}`;
      setPipelines((prev) => prev.filter((item) => item._id !== deletedId));
      if (selectedPipe?._id === deletedId) setSelectedPipe(null);
      setPipeToDelete(null);
      setSuccess(`Pipeline "${deletedLabel}" deleted successfully.`);
    } catch (err) {
      setDeleteError(formatDeleteError(err));
    } finally {
      setDeleting(false);
    }
  };

  const getPipeStats = (pipelineId) => {
    const pipeReadings = readings.filter((r) => (r.pipelineId?._id || r.pipelineId) === pipelineId);
    if (pipeReadings.length === 0) return { avgPressure: '—', avgFlow: '—', sensors: [] };
    const avgP = (pipeReadings.reduce((s, r) => s + r.pressureBar, 0) / pipeReadings.length).toFixed(2);
    const avgF = (pipeReadings.reduce((s, r) => s + r.flowRateLps, 0) / pipeReadings.length).toFixed(1);
    const sensors = [...new Set(pipeReadings.map((r) => r.sensorId))];
    return { avgPressure: `${avgP} bar`, avgFlow: `${avgF} L/s`, sensors };
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Pipeline Monitoring</h1>
          <p className="page-subtitle">
            Interactive network topology, health indicators, sensor locations, and hydraulic statistics
          </p>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span className="card-title-group">
              <GitBranch size={18} color="var(--cyan)" /> Interactive Pipeline Topology
            </span>
          </div>
          {loading ? (
            <div className="empty-state">Loading pipeline topology...</div>
          ) : pipelines.length === 0 ? (
            <div className="empty-state">Register a pipeline below to visualize the network.</div>
          ) : (
            <div className="pipeline-health-list">
              {pipelines.map((p) => {
                const isSelected = selectedPipe?._id === p._id;
                const strokeColor =
                  p.status === 'active'
                    ? '#10B981'
                    : p.status === 'leak_suspected'
                      ? '#EF4444'
                      : '#F59E0B';
                const stats = getPipeStats(p._id);

                return (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => setSelectedPipe(p)}
                    className={`topology-item${isSelected ? ' selected' : ''}`}
                  >
                    <div className="pipeline-health-header">
                      <span className="cell-strong">
                        {p.pipelineCode} — {p.name}
                      </span>
                      <StatusBadge value={p.status} />
                    </div>
                    <svg width="100%" height="28" viewBox="0 0 400 28" aria-hidden="true">
                      <line x1="16" y1="14" x2="384" y2="14" stroke="rgba(148,163,184,0.22)" strokeWidth="6" strokeLinecap="round" />
                      <line x1="16" y1="14" x2="384" y2="14" stroke={strokeColor} strokeWidth="3" strokeDasharray={p.status === 'leak_suspected' ? '8 5' : undefined} strokeLinecap="round" />
                      <circle cx="16" cy="14" r="6" fill="#3B82F6" />
                      <circle cx="200" cy="14" r="5" fill={strokeColor} />
                      <circle cx="384" cy="14" r="6" fill="#06B6D4" />
                    </svg>
                    <div className="health-row">
                      <span>Sensors: {stats.sensors.length > 0 ? stats.sensors.join(', ') : 'None'}</span>
                      <span>Avg: {stats.avgPressure} &middot; {stats.avgFlow}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">Selected Pipeline Diagnostics</div>
          {!selectedPipe ? (
            <div className="empty-state">Select a pipeline from the topology to inspect details.</div>
          ) : (
            (() => {
              const stats = getPipeStats(selectedPipe._id);
              return (
                <div className="pipeline-health-list">
                  <div className="stat-card-top">
                    <div>
                      <div className="brand-sub">{selectedPipe.pipelineCode}</div>
                      <div className="cell-strong" style={{ fontSize: '1.2rem' }}>{selectedPipe.name}</div>
                    </div>
                    <StatusBadge value={selectedPipe.status} />
                  </div>
                  <div className="grid-2-compact">
                    <div className="metric-tile">
                      <div className="metric-tile-label">Avg Pressure</div>
                      <div className="metric-tile-value">{stats.avgPressure}</div>
                    </div>
                    <div className="metric-tile">
                      <div className="metric-tile-label">Avg Flow Rate</div>
                      <div className="metric-tile-value">{stats.avgFlow}</div>
                    </div>
                    <div className="metric-tile">
                      <div className="metric-tile-label">Dimensions</div>
                      <div className="metric-tile-value">{selectedPipe.diameterMm} mm &middot; {selectedPipe.lengthMeters} m</div>
                    </div>
                    <div className="metric-tile">
                      <div className="metric-tile-label">Material / Year</div>
                      <div className="metric-tile-value" style={{ textTransform: 'capitalize' }}>
                        {selectedPipe.material.replace(/_/g, ' ')} ({selectedPipe.installYear})
                      </div>
                    </div>
                  </div>
                  <div className="card-title-group cell-muted">
                    <MapPin size={14} color="var(--cyan)" />
                    Zone: <strong style={{ color: 'var(--text)' }}>{selectedPipe.zoneId?.name || '—'}</strong>
                    {selectedPipe.location?.startLat != null && (
                      <span>
                        ({selectedPipe.location.startLat.toFixed(4)}, {selectedPipe.location.startLng.toFixed(4)})
                      </span>
                    )}
                  </div>
                </div>
              );
            })()
          )}
        </div>
      </div>

      <div className="card card-spaced">
        <div className="card-title">
          <span className="card-title-group">
            <Plus size={17} color="var(--cyan)" /> Register New Pipeline
          </span>
        </div>
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field">
            <label htmlFor="pipe-code">Pipeline Code</label>
            <input id="pipe-code" required value={form.pipelineCode} onChange={(e) => setForm({ ...form, pipelineCode: e.target.value })} placeholder="PIPE-E401" />
          </div>
          <div className="field">
            <label htmlFor="pipe-name">Name</label>
            <input id="pipe-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="East Feeder Line" />
          </div>
          <div className="field">
            <label htmlFor="pipe-zone">Zone</label>
            <select id="pipe-zone" required value={form.zoneId} onChange={(e) => setForm({ ...form, zoneId: e.target.value })}>
              {zones.map((z) => <option key={z._id} value={z._id}>{z.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="pipe-material">Material</label>
            <select id="pipe-material" value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })}>
              <option value="ductile_iron">Ductile Iron</option>
              <option value="hdpe">HDPE</option>
              <option value="pvc">PVC</option>
              <option value="steel">Steel</option>
              <option value="cast_iron">Cast Iron</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="pipe-diam">Diameter (mm)</label>
            <input id="pipe-diam" type="number" required value={form.diameterMm} onChange={(e) => setForm({ ...form, diameterMm: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="pipe-year">Install Year</label>
            <input id="pipe-year" type="number" required value={form.installYear} onChange={(e) => setForm({ ...form, installYear: e.target.value })} />
          </div>
          <div className="field field-end">
            <button className="btn btn-primary" type="submit">Add Pipeline</button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-title">All Registered Pipelines</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Zone</th>
                <th>Material</th>
                <th>Diameter</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pipelines.map((p) => (
                <tr key={p._id}>
                  <td className="cell-strong">{p.pipelineCode}</td>
                  <td>{p.name}</td>
                  <td>{p.zoneId?.name || '—'}</td>
                  <td style={{ textTransform: 'capitalize' }}>{p.material.replace(/_/g, ' ')}</td>
                  <td>{p.diameterMm} mm</td>
                  <td><StatusBadge value={p.status} /></td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={deleting && pipeToDelete?._id === p._id}
                      onClick={() => openDeleteModal(p)}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pipeToDelete)}
        title="Delete Pipeline?"
        subjectLabel="Pipeline"
        subjectName={pipeToDelete ? `${pipeToDelete.pipelineCode} — ${pipeToDelete.name}` : ''}
        warningText="This action cannot be undone."
        confirmLabel="Delete Pipeline"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={closeDeleteModal}
      />
    </div>
  );
}
