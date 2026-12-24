import { useCallback, useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileBarChart, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useDataSync } from '../hooks/useDataSync';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';

export default function ReportsPage() {
  const [reports, setReports] = useState([]);
  const [readings, setReadings] = useState([]);
  const [predictions, setPredictions] = useState([]);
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
    Promise.all([
      api.get(`/reports?page=${page}&limit=10`),
      api.get('/sensor-readings?limit=30'),
      api.get('/predictions?limit=30'),
    ])
      .then(([repRes, readRes, predRes]) => {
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
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load analytics & reports'))
      .finally(() => setLoading(false));
  }, [page]);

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

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">LEAKVISION ML &mdash; Analytics & Pipeline Health Reports</h1>
          <p className="page-subtitle">
            Historical sensor performance, leakage trends, and MongoDB-aggregated audit reports
          </p>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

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
