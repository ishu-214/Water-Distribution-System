import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRightCircle, Eye, MessageSquarePlus, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDataSync } from '../hooks/useDataSync';
import ComplaintEvidenceModal from '../components/ComplaintEvidenceModal';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export default function ComplaintsPage() {
  const { user } = useAuth();
  const canManage = ['admin', 'operator', 'engineer'].includes(user?.role);
  const fileInputRef = useRef(null);

  const [complaints, setComplaints] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [form, setForm] = useState({
    category: 'pipeline_leakage',
    title: '',
    description: '',
    location: '',
    address: '',
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [evidenceComplaint, setEvidenceComplaint] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(() => {
    api
      .get(`/complaints?page=${page}&limit=10`)
      .then((res) => {
        setComplaints(res.data.data || []);
        setPagination(res.data.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 });
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load complaints'));
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  useDataSync(load);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const clearSelectedImage = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageSelect = (file) => {
    setError('');
    if (!file) {
      clearSelectedImage();
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      clearSelectedImage();
      setError('Invalid file type. Only JPEG, PNG, WEBP, and GIF images are allowed.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      clearSelectedImage();
      setError('Complaint photo must be under 5 MB.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const payload = new FormData();
      payload.append('category', form.category);
      payload.append('title', form.title);
      payload.append('description', form.description);
      payload.append('location', form.location);
      payload.append('address', form.address);
      if (selectedFile) {
        payload.append('evidence', selectedFile);
      }

      const { data } = await api.post('/complaints', payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm({ category: 'pipeline_leakage', title: '', description: '', location: '', address: '' });
      clearSelectedImage();
      setSuccess(`Complaint ${data.complaintCode} submitted successfully.`);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit complaint');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await api.patch(`/complaints/${id}/status`, { status });
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update complaint status');
    }
  };

  const handleConvert = async (id) => {
    setError('');
    setSuccess('');
    try {
      const { data } = await api.post(`/complaints/${id}/convert`, {});
      setSuccess(`Converted to incident ${data.incident.incidentCode}.`);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to convert complaint');
    }
  };

  const hasEvidence = (c) => Boolean(c.imageUrl || c.imageData || c.evidenceFile?.filename);

  return (
    <div>
      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      <div className="card card-spaced">
        <div className="card-title">
          <span className="card-title-group">
            <MessageSquarePlus size={17} color="var(--cyan)" /> Submit Water Distribution Complaint
          </span>
        </div>
        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label htmlFor="cmp-cat">Category</label>
            <select id="cmp-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="pipeline_leakage">Pipeline Leakage</option>
              <option value="supply_interruption">Supply Interruption</option>
              <option value="water_wastage">Water Wastage</option>
              <option value="damaged_pipeline">Damaged Pipeline</option>
              <option value="low_pressure">Low Water Pressure</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="cmp-title">Title</label>
            <input id="cmp-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Water leaking near main gate" />
          </div>
          <div className="field">
            <label htmlFor="cmp-loc">Location / Landmark</label>
            <input id="cmp-loc" required value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="MG Road Junction" />
          </div>
          <div className="field">
            <label htmlFor="cmp-addr">Address</label>
            <input id="cmp-addr" required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="42 Central Avenue" />
          </div>
          <div className="field">
            <label htmlFor="cmp-desc">Description</label>
            <input id="cmp-desc" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Continuous water flow from pavement" />
          </div>
          <div className="field">
            <label htmlFor="cmp-photo">Photo Evidence (optional, max 5 MB)</label>
            <input
              ref={fileInputRef}
              id="cmp-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => handleImageSelect(e.target.files?.[0])}
            />
          </div>
          <div className="field field-end">
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>

        {previewUrl && selectedFile && (
          <div
            style={{
              marginTop: '1rem',
              padding: '0.75rem',
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: '0.55rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <img
                src={previewUrl}
                alt="Complaint evidence preview"
                style={{ width: 68, height: 68, objectFit: 'cover', borderRadius: '0.4rem', border: '1px solid var(--border)' }}
              />
              <div>
                <div className="cell-strong">{selectedFile.name}</div>
                <div className="cell-muted">{Math.max(1, Math.round(selectedFile.size / 1024))} KB &middot; Ready to upload</div>
              </div>
            </div>
            <button type="button" className="btn btn-danger btn-sm" onClick={clearSelectedImage}>
              <Trash2 size={13} /> Remove
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">Complaints ({pagination.total})</div>
        {complaints.length === 0 ? (
          <div className="empty-state">No complaints submitted yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Title & Location</th>
                  <th>Category</th>
                  <th>Evidence</th>
                  <th>Status</th>
                  <th>Linked Incident</th>
                  {canManage && <th className="col-actions">Operator Actions</th>}
                </tr>
              </thead>
              <tbody>
                {complaints.map((c) => (
                  <tr key={c._id}>
                    <td className="cell-strong">{c.complaintCode}</td>
                    <td>
                      <div className="cell-strong">{c.title}</div>
                      <div className="cell-muted">{c.location} &middot; {c.address}</div>
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{c.category.replace(/_/g, ' ')}</td>
                    <td>
                      {hasEvidence(c) ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEvidenceComplaint(c)}
                        >
                          <Eye size={13} /> View Evidence
                        </button>
                      ) : (
                        <span className="cell-muted">None</span>
                      )}
                    </td>
                    <td><StatusBadge value={c.status} /></td>
                    <td>{c.linkedIncidentId?.incidentCode || '—'}</td>
                    {canManage && (
                      <td className="col-actions">
                        <div className="table-actions">
                          {c.status === 'submitted' && (
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleStatusChange(c._id, 'under_review')}>
                              Review
                            </button>
                          )}
                          {!c.linkedIncidentId && c.status !== 'rejected' && (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => handleConvert(c._id)}>
                              <ArrowRightCircle size={13} /> Convert to Incident
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} limit={pagination.limit} onPageChange={setPage} />
      </div>

      <ComplaintEvidenceModal complaint={evidenceComplaint} onClose={() => setEvidenceComplaint(null)} />
    </div>
  );
}
