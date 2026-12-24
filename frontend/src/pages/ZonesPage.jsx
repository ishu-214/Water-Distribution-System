import { useEffect, useState } from 'react';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import api from '../api/client';
import StatusBadge from '../components/StatusBadge';

const INITIAL_FORM = {
  zoneCode: '',
  name: '',
  district: '',
  populationServed: 10000,
  areaSqKm: 5,
  targetPressureBar: 3.5,
  status: 'normal',
};

export default function ZonesPage() {
  const [zones, setZones] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api
      .get('/zones')
      .then((res) => setZones(res.data))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load distribution zones'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/zones', {
        ...form,
        populationServed: Number(form.populationServed),
        areaSqKm: Number(form.areaSqKm),
        targetPressureBar: Number(form.targetPressureBar),
      });
      setForm(INITIAL_FORM);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create zone');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/zones/${id}`);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Delete failed');
    }
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">Distribution Zones</h1>
          <p className="page-subtitle">Regional pressure targets and sector health status</p>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="card card-spaced">
        <div className="card-title">
          <span className="card-title-group">
            <Plus size={17} color="var(--cyan)" /> Add Distribution Zone
          </span>
        </div>
        <form onSubmit={handleCreate} className="form-grid">
          <div className="field">
            <label htmlFor="zone-code">Zone Code</label>
            <input id="zone-code" required value={form.zoneCode} onChange={(e) => setForm({ ...form, zoneCode: e.target.value })} placeholder="ZONE-EAST-04" />
          </div>
          <div className="field">
            <label htmlFor="zone-name">Zone Name</label>
            <input id="zone-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="East Commercial Hub" />
          </div>
          <div className="field">
            <label htmlFor="zone-district">District</label>
            <input id="zone-district" required value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} placeholder="East District" />
          </div>
          <div className="field">
            <label htmlFor="zone-pressure">Target Pressure (bar)</label>
            <input id="zone-pressure" type="number" step="0.1" required value={form.targetPressureBar} onChange={(e) => setForm({ ...form, targetPressureBar: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="zone-status">Status</label>
            <select id="zone-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="normal">Normal</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </div>
          <div className="field field-end">
            <button className="btn btn-primary" type="submit">Create Zone</button>
          </div>
        </form>
      </div>

      {loading ? (
        <div className="card empty-state">Loading distribution zones...</div>
      ) : zones.length === 0 ? (
        <div className="card empty-state">No distribution zones registered yet.</div>
      ) : (
        <div className="grid-3">
          {zones.map((z) => (
            <div key={z._id} className="card card-hover">
              <div className="stat-card-top" style={{ marginBottom: '0.85rem' }}>
                <div>
                  <div className="brand-sub">{z.zoneCode}</div>
                  <div className="cell-strong" style={{ fontSize: '1.05rem', marginTop: '0.15rem' }}>{z.name}</div>
                </div>
                <StatusBadge value={z.status} />
              </div>
              <div className="grid-2-compact" style={{ marginBottom: '1rem' }}>
                <div className="metric-tile">
                  <div className="metric-tile-label">Target Pressure</div>
                  <div className="metric-tile-value">{z.targetPressureBar} bar</div>
                </div>
                <div className="metric-tile">
                  <div className="metric-tile-label">Population</div>
                  <div className="metric-tile-value">{(z.populationServed || 0).toLocaleString()}</div>
                </div>
              </div>
              <div className="health-row" style={{ marginBottom: '0.85rem' }}>
                <span className="card-title-group cell-muted">
                  <MapPin size={14} color="var(--cyan)" /> {z.district}
                </span>
              </div>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(z._id)}>
                <Trash2 size={14} /> Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
