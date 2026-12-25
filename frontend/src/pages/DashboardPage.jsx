import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  MessageSquareWarning,
  Radio,
  Wrench,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDataSync } from '../hooks/useDataSync';
import LiveDemoPanel from '../components/LiveDemoPanel';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';

export default function DashboardPage() {
  const { user } = useAuth();
  const role = user?.role || 'operator';

  const [dash, setDash] = useState(null);
  const [pipelines, setPipelines] = useState([]);
  const [readings, setReadings] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [techIncidents, setTechIncidents] = useState([]);
  const [citizenComplaints, setCitizenComplaints] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(() => {
    if (role === 'citizen') {
      api
        .get('/complaints?limit=50')
        .then((res) => setCitizenComplaints(res.data.data || []))
        .catch((err) => setError(err.response?.data?.error || 'Failed to load citizen dashboard'))
        .finally(() => setLoading(false));
      return;
    }

    if (role === 'technician') {
      api
        .get('/incidents?limit=50')
        .then((res) => setTechIncidents(res.data.data || []))
        .catch((err) => setError(err.response?.data?.error || 'Failed to load technician dashboard'))
        .finally(() => setLoading(false));
      return;
    }

    Promise.all([
      api.get('/reports/dashboard'),
      api.get('/pipelines'),
      api.get('/sensor-readings?limit=40'),
      api.get('/predictions?limit=20'),
    ])
      .then(([dashRes, pipeRes, readRes, predRes]) => {
        setDash(dashRes.data);
        setPipelines(pipeRes.data);
        setReadings(readRes.data);
        setPredictions(predRes.data);
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load network dashboard'))
      .finally(() => setLoading(false));
  }, [role]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useDataSync(loadDashboard);

  if (error) return <div className="error-banner">{error}</div>;
  if (loading) {
    return (
      <div className="card empty-state">
        <Activity size={24} color="var(--cyan)" />
        <div>Loading real-time LEAKVISION ML telemetry...</div>
      </div>
    );
  }

  // Citizen Dashboard
  if (role === 'citizen') {
    const pending = citizenComplaints.filter((c) => ['submitted', 'received', 'under_review'].includes(c.status)).length;
    const inProgress = citizenComplaints.filter((c) => ['assigned', 'in_progress'].includes(c.status)).length;
    const resolved = citizenComplaints.filter((c) => c.status === 'resolved').length;

    return (
      <div>
        <section className="grid-4" aria-label="Citizen complaint summary">
          <StatCard label="Submitted Complaints" value={citizenComplaints.length} subtext="Total reported" icon={MessageSquareWarning} color="#06B6D4" />
          <StatCard label="Pending Review" value={pending} subtext="Awaiting operator triage" icon={Activity} color="#F59E0B" />
          <StatCard label="Under Investigation" value={inProgress} subtext="Assigned to field crew" icon={Wrench} color="#3B82F6" />
          <StatCard label="Resolved Complaints" value={resolved} subtext="Verified complete" icon={CheckCircle2} color="#10B981" />
        </section>
        <div className="card">
          <div className="card-title">
            <span>My Recent Complaints</span>
            <Link to="/complaints" className="btn btn-primary btn-sm">Open Citizen Portal</Link>
          </div>
          {citizenComplaints.length === 0 ? (
            <div className="empty-state">No complaints submitted yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Code</th><th>Title</th><th>Location</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {citizenComplaints.slice(0, 6).map((c) => (
                    <tr key={c._id}>
                      <td className="cell-strong">{c.complaintCode}</td>
                      <td>{c.title}</td>
                      <td>{c.location}</td>
                      <td><StatusBadge value={c.status} /></td>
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

  // Maintenance Technician Dashboard
  if (role === 'technician') {
    const pending = techIncidents.filter((i) => i.status === 'assigned').length;
    const inProg = techIncidents.filter((i) => i.status === 'in_progress').length;
    const completed = techIncidents.filter((i) => ['awaiting_verification', 'resolved', 'closed'].includes(i.status)).length;
    const highPrio = techIncidents.filter((i) => ['high', 'critical'].includes(i.priority)).length;

    return (
      <div>
        <section className="grid-4" aria-label="Technician task summary">
          <StatCard label="Assigned Incidents" value={techIncidents.length} subtext="Total assigned to you" icon={Wrench} color="#06B6D4" />
          <StatCard label="Pending Tasks" value={pending} subtext={`${highPrio} high/critical priority`} icon={AlertTriangle} color="#F59E0B" />
          <StatCard label="In-Progress Repairs" value={inProg} subtext="Active field work" icon={Activity} color="#3B82F6" />
          <StatCard label="Completed / Submitted" value={completed} subtext="Awaiting or verified" icon={CheckCircle2} color="#10B981" />
        </section>
        <div className="card">
          <div className="card-title">
            <span>Assigned Maintenance Queue</span>
            <Link to="/incidents" className="btn btn-primary btn-sm">Update Repairs</Link>
          </div>
          {techIncidents.length === 0 ? (
            <div className="empty-state">No incidents assigned to you right now.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Code</th><th>Title</th><th>Pipeline</th><th>Priority</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {techIncidents.slice(0, 8).map((i) => (
                    <tr key={i._id}>
                      <td className="cell-strong">{i.incidentCode}</td>
                      <td>{i.title}</td>
                      <td>{i.pipelineId?.pipelineCode || '—'}</td>
                      <td><StatusBadge value={i.priority} /></td>
                      <td><StatusBadge value={i.status} /></td>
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

  if (!dash) return null;

  const latestBySensor = new Map();
  for (const r of readings) {
    if (!latestBySensor.has(r.sensorId)) {
      latestBySensor.set(r.sensorId, r);
    }
  }
  const uniqueSensors = Array.from(latestBySensor.values());
  const normalPipelines = pipelines.filter((p) => p.status === 'active').length;
  const activePipelines = pipelines.filter((p) => p.status !== 'inactive').length;

  const telemetryTrend = readings
    .slice(0, 14)
    .reverse()
    .map((r) => ({
      sensor: r.sensorId,
      pressure: r.pressureBar,
      flow: r.flowRateLps,
    }));

  const leakageTrend = predictions
    .slice(0, 12)
    .reverse()
    .map((p, idx) => ({
      label: p.pipelineId?.pipelineCode || `#${idx + 1}`,
      probability: Math.round(p.leakProbability * 100),
    }));

  return (
    <div>
      <section className="grid-4" aria-label="Key performance indicators">
        <StatCard
          label="Sensors & Readings"
          value={dash.counts.totalReadings}
          subtext={`${dash.counts.totalSensors ?? uniqueSensors.length} sensors · ${dash.counts.healthySensors ?? 0} online`}
          icon={Radio}
          color="#06B6D4"
        />
        <StatCard
          label="Active Pipelines"
          value={dash.counts.activePipelines ?? activePipelines}
          subtext={`${dash.counts.totalPipelines} total · ${dash.counts.leakSuspectedPipelines ?? 0} leak suspected`}
          icon={GitBranch}
          color="#3B82F6"
        />
        <StatCard
          label="Alerts & Incidents"
          value={dash.counts.openAlerts}
          subtext={`${dash.counts.openIncidents ?? 0} open incidents · ${dash.counts.pendingVerification ?? 0} awaiting verify`}
          icon={AlertTriangle}
          color="#F59E0B"
        />
        <StatCard
          label="Normal Pipelines"
          value={dash.counts.normalPipelines ?? normalPipelines}
          subtext={`${dash.counts.normalPredictions ?? 0} normal / ${dash.counts.totalPredictions ?? 0} ML predictions`}
          icon={CheckCircle2}
          color="#10B981"
        />
      </section>

      <LiveDemoPanel pipelines={pipelines} onSimulated={loadDashboard} />

      <section className="grid-2" aria-label="Telemetry analytics charts">
        <div className="card">
          <div className="card-title">
            <span>Pressure (bar) & Flow Rate (L/s) Telemetry</span>
          </div>
          {telemetryTrend.length === 0 ? (
            <div className="empty-state">No sensor readings available yet.</div>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer>
                <AreaChart data={telemetryTrend}>
                  <defs>
                    <linearGradient id="gradPressure" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.42} />
                      <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradFlow" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                  <XAxis dataKey="sensor" stroke="#94A3B8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111D30',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Area type="monotone" dataKey="pressure" name="Pressure (bar)" stroke="#06B6D4" fill="url(#gradPressure)" strokeWidth={2} />
                  <Area type="monotone" dataKey="flow" name="Flow (L/s)" stroke="#3B82F6" fill="url(#gradFlow)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">
            <span>Leakage Probability Trend (%)</span>
          </div>
          {leakageTrend.length === 0 ? (
            <div className="empty-state">No ML predictions recorded yet.</div>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer>
                <BarChart data={leakageTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                  <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94A3B8" fontSize={11} domain={[0, 100]} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111D30',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Bar dataKey="probability" name="Leak Probability (%)" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <section className="grid-2" aria-label="Sensor and pipeline status">
        <div className="card">
          <div className="card-title">Real-Time Sensor Status</div>
          {uniqueSensors.length === 0 ? (
            <div className="empty-state">No sensors reporting yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Sensor ID</th>
                    <th>Pipeline</th>
                    <th>Pressure</th>
                    <th>Flow</th>
                    <th>Acoustic</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {uniqueSensors.slice(0, 6).map((s) => (
                    <tr key={s._id}>
                      <td className="cell-strong">{s.sensorId}</td>
                      <td>{s.pipelineId?.pipelineCode || '—'}</td>
                      <td>{s.pressureBar} bar</td>
                      <td>{s.flowRateLps} L/s</td>
                      <td>{s.acousticDb} dB</td>
                      <td><StatusBadge value="online" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">Pipeline Health Overview</div>
          {pipelines.length === 0 ? (
            <div className="empty-state">No pipelines configured.</div>
          ) : (
            <div className="pipeline-health-list">
              {pipelines.slice(0, 6).map((p) => {
                const healthPct =
                  p.status === 'active'
                    ? 96
                    : p.status === 'leak_suspected'
                      ? 42
                      : p.status === 'under_repair'
                        ? 60
                        : 20;
                const fillColor =
                  healthPct >= 80
                    ? 'var(--success)'
                    : healthPct >= 50
                      ? 'var(--warning)'
                      : 'var(--danger)';

                return (
                  <div key={p._id} className="pipeline-health-item">
                    <div className="pipeline-health-header">
                      <span>
                        <span className="cell-strong">{p.pipelineCode}</span>{' '}
                        <span className="cell-muted">— {p.name}</span>
                      </span>
                      <StatusBadge value={p.status} />
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${healthPct}%`, background: fillColor }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
