import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileBarChart, Printer, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useDataSync } from '../hooks/useDataSync';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';

export default function ReportsPage() {
  const [reports, setReports] = useState([]);
  const [readings, setReadings] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [operational, setOperational] = useState(null);
  const [zones, setZones] = useState([]);
  const [pipelinesList, setPipelinesList] = useState([]);
  const [alertsList, setAlertsList] = useState([]);
  const [filters, setFilters] = useState({ startDate: '', endDate: '', zoneId: '', pipelineId: '' });
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [title, setTitle] = useState('');
  const [reportType, setReportType] = useState('daily_summary');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [reportToDelete, setReportToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = useCallback(() => {
    const opParams = new URLSearchParams();
    if (filters.startDate) opParams.set('startDate', filters.startDate);
    if (filters.endDate) opParams.set('endDate', filters.endDate);
    if (filters.zoneId) opParams.set('zoneId', filters.zoneId);
    if (filters.pipelineId) opParams.set('pipelineId', filters.pipelineId);

    Promise.all([
      api.get(`/reports?page=${page}&limit=10`),
      api.get('/sensor-readings?limit=30'),
      api.get('/predictions?limit=30'),
      api.get(`/reports/operational?${opParams.toString()}`),
      api.get('/zones?limit=100'),
      api.get('/pipelines?limit=100'),
      api.get('/alerts?limit=200'),
    ])
      .then(([repRes, readRes, predRes, opRes, zoneRes, pipeRes, alertRes]) => {
        const items = repRes.data.data || [];
        const pag = repRes.data.pagination || { total: items.length, page: 1, limit: 10, totalPages: 1 };
        if (page > pag.totalPages && pag.totalPages >= 1) {
          setPage(pag.totalPages);
          return;
        }
        setReports(items);
        setPagination(pag);
        setReadings(readRes.data);
        setPredictions(predRes.data);
        setOperational(opRes.data);
        setZones(zoneRes.data);
        setPipelinesList(pipeRes.data);
        setAlertsList(alertRes.data);
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load analytics & reports'))
      .finally(() => setLoading(false));
  }, [page, filters]);

  const exportCsv = () => {
    if (!operational?.summary) return;
    const rows = ['Metric,Value', ...Object.entries(operational.summary).map(([k, v]) => `${k},${v}`)];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leakvision-operational-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    load();
  }, [load]);

  useDataSync(load);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.post('/reports/generate', { title: title || undefined, reportType });
      setTitle('');
      setPage(1);
      setSuccess('Report generated successfully.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to generate report');
    }
  };

  const confirmDelete = async () => {
    if (!reportToDelete || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/reports/${reportToDelete._id}`);
      setReportToDelete(null);
      setSuccess('Report deleted successfully.');
      load();
    } catch (err) {
      setDeleteError(err.response?.data?.error || 'Failed to delete report.');
    } finally {
      setDeleting(false);
    }
  };

  const historicalChart = readings
    .slice(0, 15)
    .reverse()
    .map((r) => ({
      time: new Date(r.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      pressure: r.pressureBar,
      acoustic: r.acousticDb,
    }));

  const leakTrendChart = predictions
    .slice(0, 15)
    .reverse()
    .map((p, idx) => ({
      label: p.pipelineId?.pipelineCode || `#${idx + 1}`,
      probability: Math.round(p.leakProbability * 100),
      lossLph: p.estimatedLossLph,
    }));

  // Zone-wise alerts bar chart
  const zoneCountsMap = new Map();
  alertsList.forEach((a) => {
    const zName = a.zoneId?.zoneCode || a.zoneId?.name || 'Unassigned';
    zoneCountsMap.set(zName, (zoneCountsMap.get(zName) || 0) + 1);
  });
  const zoneBarData = Array.from(zoneCountsMap.entries()).map(([zone, count]) => ({ zone, count }));

  // Alert status distribution donut chart
  const statusMap = new Map();
  alertsList.forEach((a) => {
    statusMap.set(a.status, (statusMap.get(a.status) || 0) + 1);
  });
  const DONUT_COLORS = ['#EF4444', '#F59E0B', '#3B82F6', '#10B981', '#06B6D4', '#94A3B8'];
  const alertDonutData = Array.from(statusMap.entries()).map(([name, value]) => ({
    name: name.replace(/_/g, ' '),
    value,
  }));

  const applyPreset = (days) => {
    if (!days) {
      setFilters((prev) => ({ ...prev, startDate: '', endDate: '' }));
      return;
    }
    const end = new Date();
    const start = new Date(end.getTime() - days * 24 * 3600 * 1000);
    setFilters((prev) => ({
      ...prev,
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
    }));
  };

  return (
    <div>
      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="card card-spaced">
        <div className="card-title">
          <span>Operational Summary & Export</span>
          <div className="header-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset(1)}>Daily</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset(7)}>Weekly</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset(30)}>Monthly</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset(0)}>All Time</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={exportCsv}>
              <Download size={14} /> Export CSV
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
              <Printer size={14} /> Print / PDF
            </button>
          </div>
        </div>
        <div className="form-grid" style={{ marginBottom: '1rem' }}>
          <div className="field">
            <label htmlFor="op-start">Start Date</label>
            <input id="op-start" type="date" value={filters.startDate} onChange={(e) => setFilters({ ...filters, startDate: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="op-end">End Date</label>
            <input id="op-end" type="date" value={filters.endDate} onChange={(e) => setFilters({ ...filters, endDate: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="op-zone">Zone Filter</label>
            <select id="op-zone" value={filters.zoneId} onChange={(e) => setFilters({ ...filters, zoneId: e.target.value })}>
              <option value="">All Zones</option>
              {zones.map((z) => <option key={z._id} value={z._id}>{z.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="op-pipe">Pipeline Filter</label>
            <select id="op-pipe" value={filters.pipelineId} onChange={(e) => setFilters({ ...filters, pipelineId: e.target.value })}>
              <option value="">All Pipelines</option>
              {pipelinesList.map((p) => <option key={p._id} value={p._id}>{p.pipelineCode} — {p.name}</option>)}
            </select>
          </div>
        </div>
        {operational?.summary && (
          <div className="grid-4" style={{ marginBottom: 0 }}>
            <div className="metric-tile">
              <div className="metric-tile-label">Pipelines (Active / Leak)</div>
              <div className="metric-tile-value">{operational.summary.totalPipelines} ({operational.summary.activePipelines} / {operational.summary.leakSuspectedPipelines})</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Sensors (Healthy / Unhealthy)</div>
              <div className="metric-tile-value">{operational.summary.totalSensors} ({operational.summary.healthySensors} / {operational.summary.unhealthySensors})</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Readings (Real / Demo)</div>
              <div className="metric-tile-value">{operational.summary.totalReadings} ({operational.summary.realOrImportedReadings} / {operational.summary.demoReadings})</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Verified Alerts / False Alarms</div>
              <div className="metric-tile-value">{operational.summary.verifiedAlerts} / {operational.summary.falseAlarms}</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Est. Water Loss Rate</div>
              <div className="metric-tile-value">{operational.summary.estimatedWaterLossLph ?? 0} L/h</div>
            </div>
            <div className="metric-tile">
              <div className="metric-tile-label">Avg Repair Time</div>
              <div className="metric-tile-value">
                {operational.summary.avgRepairTimeHours != null ? `${operational.summary.avgRepairTimeHours} hrs` : '—'}
              </div>
            </div>
          </div>
        )}
        {operational?.waterLossMethodology && (
          <p className="cell-muted" style={{ marginTop: '0.75rem' }}>
            Note: {operational.waterLossMethodology}
          </p>
        )}
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">Historical Sensor Performance (Pressure vs Acoustic)</div>
          {historicalChart.length === 0 ? (
            <div className="empty-state">No historical sensor data available.</div>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer>
                <LineChart data={historicalChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                  <XAxis dataKey="time" stroke="#94A3B8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111D30',
                      border: '1px solid rgba(148,163,184,0.2)',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                    }}
                  />
                  <Line type="monotone" dataKey="pressure" name="Pressure (bar)" stroke="#06B6D4" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="acoustic" name="Acoustic (dB)" stroke="#F59E0B" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">Leakage Trends (Probability %)</div>
          {leakTrendChart.length === 0 ? (
            <div className="empty-state">No prediction trends available.</div>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer>
                <LineChart data={leakTrendChart}>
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
                  <Line type="monotone" dataKey="probability" name="Leak Prob (%)" stroke="#3B82F6" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">Alerts by Distribution Zone</div>
          {zoneBarData.length === 0 ? (
            <div className="empty-state">No zone alert data available.</div>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer>
                <BarChart data={zoneBarData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                  <XAxis dataKey="zone" stroke="#94A3B8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#111D30', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '8px', color: '#F8FAFC' }} />
                  <Bar dataKey="count" name="Alerts" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">Alert Status Distribution</div>
          {alertDonutData.length === 0 ? (
            <div className="empty-state">No alerts recorded yet.</div>
          ) : (
            <div className="chart-container">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={alertDonutData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={90} paddingAngle={3}>
                    {alertDonutData.map((entry, idx) => (
                      <Cell key={entry.name} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#111D30', border: '1px solid rgba(148,163,184,0.2)', borderRadius: '8px', color: '#F8FAFC' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="card card-spaced">
        <div className="card-title">
          <span className="card-title-group">
            <FileBarChart size={18} color="var(--cyan)" /> Generate Pipeline Health Report
          </span>
        </div>
        <form onSubmit={handleGenerate} className="form-grid">
          <div className="field">
            <label htmlFor="rep-title">Report Title (optional)</label>
            <input id="rep-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Daily Network Audit" />
          </div>
          <div className="field">
            <label htmlFor="rep-type">Report Type</label>
            <select id="rep-type" value={reportType} onChange={(e) => setReportType(e.target.value)}>
              <option value="daily_summary">Daily Summary</option>
              <option value="leakage_incident">Leakage Incident</option>
              <option value="zone_audit">Zone Audit</option>
              <option value="ml_performance">ML Performance</option>
            </select>
          </div>
          <div className="field field-end">
            <button className="btn btn-primary" type="submit">Generate Report</button>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-title">Published Reports ({pagination.total})</div>
        {loading ? (
          <div className="empty-state">Loading reports...</div>
        ) : reports.length === 0 ? (
          <div className="empty-state">No reports generated yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Generated</th>
                  <th>Readings</th>
                  <th>Leaks</th>
                  <th>Open Alerts</th>
                  <th>Est. Loss (L)</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <div className="cell-strong">{r.title}</div>
                      <div className="cell-muted">{r.summary}</div>
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{r.reportType.replace(/_/g, ' ')}</td>
                    <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                    <td>{r.metrics?.totalReadings ?? 0}</td>
                    <td>{r.metrics?.leaksDetected ?? 0}</td>
                    <td>{r.metrics?.openAlerts ?? 0}</td>
                    <td>{r.metrics?.estimatedWaterLossLiters ?? 0}</td>
                    <td><StatusBadge value={r.status} /></td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={deleting && reportToDelete?._id === r._id}
                        onClick={() => {
                          setDeleteError('');
                          setReportToDelete(r);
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
        isOpen={Boolean(reportToDelete)}
        title="Delete Report?"
        subjectLabel="Report"
        subjectName={reportToDelete?.title || ''}
        warningText="This action cannot be undone."
        confirmLabel="Delete Report"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => {
          if (!deleting) setReportToDelete(null);
        }}
      />
    </div>
  );
}
