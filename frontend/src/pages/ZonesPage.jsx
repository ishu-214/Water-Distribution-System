import { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useDataSync } from '../hooks/useDataSync';
import ConfirmModal from '../components/ConfirmModal';
import Pagination from '../components/Pagination';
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

function formatDeleteError(err) {
  if (!err.response) {
    return 'Network connection error. Please verify the backend server is running.';
  }
  const status = err.response.status;
  const serverMsg = err.response.data?.error;
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to delete this distribution zone.';
  if (status === 404) return 'Distribution zone not found or already deleted.';
  if (status === 409) return serverMsg || 'Zone has active pipelines and cannot be deleted yet.';
  if (status === 400) return serverMsg || 'Invalid zone ID.';
  if (status >= 500) return 'Server error while deleting distribution zone. Please try again.';
  return serverMsg || 'Failed to delete distribution zone.';
}

export default function ZonesPage() {
  const [zones, setZones] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [zoneToDelete, setZoneToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = useCallback(() => {
    api
      .get(`/zones?page=${page}&limit=10`)
      .then((res) => {
        const items = res.data.data || [];
        const pag = res.data.pagination || { total: items.length, page: 1, limit: 10, totalPages: 1 };
        if (page > pag.totalPages && pag.totalPages >= 1) {
          setPage(pag.totalPages);
          return;
        }
        setZones(items);
        setPagination(pag);
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load distribution zones'))
      .finally(() => setLoading(false));
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  useDataSync(load);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const { data } = await api.post('/zones', {
        ...form,
        populationServed: Number(form.populationServed),
        areaSqKm: Number(form.areaSqKm),
        targetPressureBar: Number(form.targetPressureBar),
      });
      setForm(INITIAL_FORM);
      setPage(1);
      setSuccess(`Distribution zone "${data.name}" created successfully.`);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create zone');
    }
  };

  const openDeleteModal = (zone) => {
    setError('');
    setSuccess('');
    setDeleteError('');
    setZoneToDelete(zone);
  };

  const closeDeleteModal = () => {
    if (deleting) return;
    setDeleteError('');
    setZoneToDelete(null);
  };

  const confirmDelete = async () => {
    if (!zoneToDelete || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/zones/${zoneToDelete._id}`);
      const deletedName = zoneToDelete.name;
      setZoneToDelete(null);
      setSuccess(`Distribution zone "${deletedName}" deleted successfully.`);
      load();
    } catch (err) {
      setDeleteError(formatDeleteError(err));
    } finally {
      setDeleting(false);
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
      {success && <div className="success-banner">{success}</div>}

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
        <div className="card">
          <div className="grid-3" style={{ marginBottom: 0 }}>
            {zones.map((z) => (
              <div key={z._id} className="card card-hover" style={{ background: 'var(--secondary-bg)' }}>
                <div className="stat-card-top" style={{ marginBottom: '0.85rem' }}>
                  <div>
                    <div className="brand-sub">{z.zoneCode}</div>
                    <div className="cell-strong" style={{ fontSize: '1.05rem', marginTop: '0.15rem' }}>{z.name}</div>
                  </div>
                  <StatusBadge value={z.status} />
                </div>
                <div className="grid-2-compact" style={{ marginBottom: '1rem' }}>
                  <div className="metric-tile" style={{ background: 'var(--bg)' }}>
                    <div className="metric-tile-label">Target Pressure</div>
                    <div className="metric-tile-value">{z.targetPressureBar} bar</div>
                  </div>
                  <div className="metric-tile" style={{ background: 'var(--bg)' }}>
                    <div className="metric-tile-label">Population</div>
                    <div className="metric-tile-value">{(z.populationServed || 0).toLocaleString()}</div>
                  </div>
                </div>
                <div className="health-row" style={{ marginBottom: '0.85rem' }}>
                  <span className="card-title-group cell-muted">
                    <MapPin size={14} color="var(--cyan)" /> {z.district}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={deleting && zoneToDelete?._id === z._id}
                  onClick={() => openDeleteModal(z)}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            ))}
          </div>

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            limit={pagination.limit}
            onPageChange={setPage}
          />
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(zoneToDelete)}
        title="Delete Distribution Zone?"
        subjectName={zoneToDelete ? `${zoneToDelete.name} (${zoneToDelete.zoneCode})` : ''}
        warningText="This action cannot be undone."
        confirmLabel="Delete Zone"
        loading={deleting}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={closeDeleteModal}
      />
    </div>
  );
}
