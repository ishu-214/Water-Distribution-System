import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import api from '../api/client';
import { useDataSync } from '../hooks/useDataSync';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import StatCard from '../components/StatCard';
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
  if (!err.response) return 'Network connection error. Please verify the backend server is running.';
  const status = err.response.status;
  const serverMsg = err.response.data?.error;
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 404) return 'Pipeline not found or already deleted.';
  if (status === 400) return serverMsg || 'Invalid pipeline ID.';
  if (status >= 500) return 'Server error while deleting pipeline. Please try again.';
  return serverMsg || 'Failed to delete pipeline.';
}

export default function PipelinesPage() {
  const [allPipelines, setAllPipelines] = useState([]);
  const [zones, setZones] = useState([]);
  const [readings, setReadings] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [selectedPipe, setSelectedPipe] = useState(null);
  const [kpiFilter, setKpiFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pipeToDelete, setPipeToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = useCallback(async () => {
    try {
      const [pRes, zRes, rRes, predRes, alertRes] = await Promise.all([
        api.get('/pipelines?limit=200'),
        api.get('/zones?limit=200'),
        api.get('/sensor-readings?limit=200'),
        api.get('/predictions?limit=200'),
        api.get('/alerts?limit=200'),
      ]);
      setAllPipelines(pRes.data);
      setZones(zRes.data);
      setReadings(rRes.data);
      setPredictions(predRes.data);
      setAlerts(alertRes.data);
      if (zRes.data[0]) {
        setForm((prev) => (prev.zoneId ? prev : { ...prev, zoneId: zRes.data[0]._id }));
      }
      if (pRes.data[0]) {
        setSelectedPipe((prev) =>
          prev ? pRes.data.find((p) => p._id === prev._id) || pRes.data[0] : pRes.data[0]
        );
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load pipelines');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useDataSync(load);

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

  const confirmDelete = async () => {
    if (!pipeToDelete || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/pipelines/${pipeToDelete._id}`);
      const deletedLabel = `${pipeToDelete.pipelineCode} — ${pipeToDelete.name}`;
      if (selectedPipe?._id === pipeToDelete._id) setSelectedPipe(null);
      setPipeToDelete(null);
      setSuccess(`Pipeline "${deletedLabel}" deleted successfully.`);
      load();
    } catch (err) {
      setDeleteError(formatDeleteError(err));
    } finally {
      setDeleting(false);
    }
  };

  const getPipeStats = (pipelineId) => {
    const pipeReadings = readings.filter((r) => (r.pipelineId?._id || r.pipelineId) === pipelineId);
    const latestPred = predictions.find((pr) => (pr.pipelineId?._id || pr.pipelineId) === pipelineId);
    const hasCriticalAlert = alerts.some(
      (a) =>
        (a.pipelineId?._id || a.pipelineId) === pipelineId &&
        a.severity === 'critical' &&
        a.status !== 'resolved'
    );
    const isCritical = hasCriticalAlert || latestPred?.severity === 'critical';
    const predictionStatus = !latestPred
      ? 'pending'
      : latestPred.leakDetected
        ? 'leak_suspected'
        : 'normal';

    if (pipeReadings.length === 0) {
      return { avgPressure: '—', avgFlow: '—', sensors: [], latestPred, predictionStatus, isCritical };
    }
    const avgP = (pipeReadings.reduce((s, r) => s + r.pressureBar, 0) / pipeReadings.length).toFixed(2);
    const avgF = (pipeReadings.reduce((s, r) => s + r.flowRateLps, 0) / pipeReadings.length).toFixed(1);
    const sensors = [...new Set(pipeReadings.map((r) => r.sensorId))];
    return { avgPressure: `${avgP} bar`, avgFlow: `${avgF} L/s`, sensors, latestPred, predictionStatus, isCritical };
  };

  // Mutually consistent dynamic KPI calculations from MongoDB records
  const totalCount = allPipelines.length;
  const activeCount = allPipelines.filter((p) => p.status === 'active').length;
  const leakSuspectedCount = allPipelines.filter((p) => p.status === 'leak_suspected').length;
  const criticalCount = allPipelines.filter((p) => getPipeStats(p._id).isCritical).length;
  const normalCount = allPipelines.filter(
    (p) => p.status === 'active' && !getPipeStats(p._id).isCritical
  ).length;

  const filteredPipelines = allPipelines.filter((p) => {
    if (kpiFilter === 'active') return p.status === 'active';
    if (kpiFilter === 'leak_suspected') return p.status === 'leak_suspected';
    if (kpiFilter === 'critical') return getPipeStats(p._id).isCritical;
    if (kpiFilter === 'normal') return p.status === 'active' && !getPipeStats(p._id).isCritical;
    return true;
  });

  const limit = 10;
  const totalPages = Math.max(1, Math.ceil(filteredPipelines.length / limit));
  const safePage = Math.min(page, totalPages);
  const pagedPipelines = filteredPipelines.slice((safePage - 1) * limit, safePage * limit);

  const selectKpiFilter = (next) => {
    setKpiFilter((prev) => (prev === next ? 'all' : next));
    setPage(1);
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

      {/* 5 Dynamic Pipeline Monitoring KPI Cards (clickable to filter table) */}
      <section className="grid-5" aria-label="Pipeline monitoring KPIs">
        <button type="button" className="kpi-filter-btn" onClick={() => selectKpiFilter('all')}>
          <div className={kpiFilter === 'all' ? 'kpi-filter-card-active' : ''} style={{ borderRadius: 'var(--radius-md)' }}>
            <StatCard label="Total Pipelines" value={totalCount} subtext="All registered conduits" icon={GitBranch} color="#3B82F6" />
          </div>
        </button>
        <button type="button" className="kpi-filter-btn" onClick={() => selectKpiFilter('active')}>
          <div className={kpiFilter === 'active' ? 'kpi-filter-card-active' : ''} style={{ borderRadius: 'var(--radius-md)' }}>
            <StatCard label="Active Pipelines" value={activeCount} subtext="Operational status" icon={Activity} color="#06B6D4" />
          </div>
        </button>
        <button type="button" className="kpi-filter-btn" onClick={() => selectKpiFilter('leak_suspected')}>
          <div className={kpiFilter === 'leak_suspected' ? 'kpi-filter-card-active' : ''} style={{ borderRadius: 'var(--radius-md)' }}>
            <StatCard label="Leak Suspected" value={leakSuspectedCount} subtext="Anomaly flagged" icon={AlertTriangle} color="#F59E0B" />
          </div>
        </button>
        <button type="button" className="kpi-filter-btn" onClick={() => selectKpiFilter('critical')}>
          <div className={kpiFilter === 'critical' ? 'kpi-filter-card-active' : ''} style={{ borderRadius: 'var(--radius-md)' }}>
            <StatCard label="Critical Pipelines" value={criticalCount} subtext="Critical severity alerts" icon={AlertOctagon} color="#EF4444" />
          </div>
        </button>
        <button type="button" className="kpi-filter-btn" onClick={() => selectKpiFilter('normal')}>
          <div className={kpiFilter === 'normal' ? 'kpi-filter-card-active' : ''} style={{ borderRadius: 'var(--radius-md)' }}>
            <StatCard label="Normal Pipelines" value={normalCount} subtext="Normal operating state" icon={CheckCircle2} color="#10B981" />
          </div>
        </button>
      </section>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">
            <span className="card-title-group">
              <GitBranch size={18} color="var(--cyan)" /> Interactive Pipeline Topology
            </span>
          </div>
          {loading ? (
            <div className="empty-state">Loading pipeline topology...</div>
          ) : pagedPipelines.length === 0 ? (
            <div className="empty-state">No pipelines match the selected filter.</div>
          ) : (
            <div className="pipeline-health-list">
              {pagedPipelines.slice(0, 6).map((p) => {
                const isSelected = selectedPipe?._id === p._id;
                const strokeColor =
                  p.status === 'active' ? '#10B981' : p.status === 'leak_suspected' ? '#EF4444' : '#F59E0B';
                const stats = getPipeStats(p._id);

                return (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => setSelectedPipe(p)}
                    className={`topology-item${isSelected ? ' selected' : ''}`}
                  >
                    <div className="pipeline-health-header">
                      <span className="cell-strong">{p.pipelineCode} — {p.name}</span>
                      <StatusBadge value={stats.predictionStatus} />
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
                    <StatusBadge value={stats.predictionStatus} />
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
        <div className="card-title">
          <span className="card-title-group">
            <ShieldCheck size={18} color="var(--cyan)" /> All Registered Pipelines ({filteredPipelines.length})
          </span>
          {kpiFilter !== 'all' && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => selectKpiFilter('all')}>
              Clear Filter ({kpiFilter.replace(/_/g, ' ')})
            </button>
          )}
        </div>
        {pagedPipelines.length === 0 ? (
          <div className="empty-state">No pipelines found.</div>
        ) : (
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
                {pagedPipelines.map((p) => (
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
                        onClick={() => {
                          setDeleteError('');
                          setPipeToDelete(p);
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
          page={safePage}
          totalPages={totalPages}
          total={filteredPipelines.length}
          limit={limit}
          onPageChange={setPage}
        />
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
        onCancel={() => {
          if (!deleting) setPipeToDelete(null);
        }}
      />
    </div>
  );
}
