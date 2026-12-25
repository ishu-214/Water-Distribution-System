import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, Plus, UserCheck, Wrench } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDataSync } from '../hooks/useDataSync';
import ComplaintEvidenceModal from '../components/ComplaintEvidenceModal';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';

export default function IncidentsPage() {
  const { user } = useAuth();
  const isTech = user?.role === 'technician';
  const canManage = ['admin', 'operator', 'engineer'].includes(user?.role);

  const [incidents, setIncidents] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [form, setForm] = useState({ title: '', description: '', pipelineId: '', location: '', priority: 'high', dueDate: '' });
  const [repairForm, setRepairForm] = useState({ incidentId: '', action: '', notes: '', partsUsed: '', beforePhoto: '', afterPhoto: '' });
  const [evidenceComplaint, setEvidenceComplaint] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(() => {
    const reqs = [api.get(`/incidents?page=${page}&limit=10`)];
    if (canManage) {
      reqs.push(api.get('/pipelines?limit=100'), api.get('/auth/technicians'));
    }

    Promise.all(reqs)
      .then(([incRes, pipeRes, techRes]) => {
        setIncidents(incRes.data.data || []);
        setPagination(incRes.data.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 });
        if (pipeRes) setPipelines(pipeRes.data);
        if (techRes) setTechnicians(techRes.data);
      })
      .catch((err) => setError(err.response?.data?.error || 'Failed to load incidents'));
  }, [page, canManage]);

  useEffect(() => {
    load();
  }, [load]);

  useDataSync(load);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.post('/incidents', form);
      setForm({ title: '', description: '', pipelineId: '', location: '', priority: 'high', dueDate: '' });
      setSuccess('Incident created successfully.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create incident');
    }
  };

  const handleAssign = async (incidentId, technicianId) => {
    if (!technicianId) return;
    setError('');
    setSuccess('');
    try {
      await api.patch(`/incidents/${incidentId}/assign`, { technicianId });
      setSuccess('Technician assigned.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to assign technician');
    }
  };

  const handlePhotoUpload = (field, file) => {
    if (!file) return;
    if (file.size > 500 * 1024) {
      setError('Repair photo must be under 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setRepairForm((prev) => ({ ...prev, [field]: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleRepairSubmit = async (actionType) => {
    if (!repairForm.incidentId) return;
    setError('');
    setSuccess('');
    try {
      await api.patch(`/incidents/${repairForm.incidentId}/repair`, {
        actionType,
        action: repairForm.action || undefined,
        notes: repairForm.notes,
        partsUsed: repairForm.partsUsed,
        beforePhoto: repairForm.beforePhoto || undefined,
        afterPhoto: repairForm.afterPhoto || undefined,
      });
      setSuccess(
        actionType === 'submit_completion'
          ? 'Repair submitted for operator verification.'
          : 'Repair progress recorded.'
      );
      setRepairForm({ incidentId: '', action: '', notes: '', partsUsed: '', beforePhoto: '', afterPhoto: '' });
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update repair');
    }
  };

  const handleVerify = async (id, approved) => {
    let rejectionReason = '';
    if (!approved) {
      rejectionReason = window.prompt('Enter rejection reason to return to technician:') || '';
      if (!rejectionReason.trim()) return;
    }
    setError('');
    setSuccess('');
    try {
      await api.patch(`/incidents/${id}/verify`, { approved, rejectionReason });
      setSuccess(approved ? 'Repair approved and incident marked Resolved.' : 'Repair returned to technician.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Verification failed');
    }
  };

  const handleClose = async (id) => {
    try {
      await api.patch(`/incidents/${id}/close`, {});
      setSuccess('Incident closed.');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to close incident');
    }
  };

  return (
    <div>
      {error && <div className="error-banner">{error}</div>}
      {success && <div className="success-banner">{success}</div>}

      {canManage && (
        <div className="card card-spaced">
          <div className="card-title">
            <span className="card-title-group">
              <Plus size={17} color="var(--cyan)" /> Create Incident
            </span>
          </div>
          <form onSubmit={handleCreate} className="form-grid">
            <div className="field">
              <label htmlFor="inc-title">Title</label>
              <input id="inc-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Main Trunk Pressure Drop" />
            </div>
            <div className="field">
              <label htmlFor="inc-pipe">Pipeline</label>
              <select id="inc-pipe" value={form.pipelineId} onChange={(e) => setForm({ ...form, pipelineId: e.target.value })}>
                <option value="">Select pipeline...</option>
                {pipelines.map((p) => (
                  <option key={p._id} value={p._id}>{p.pipelineCode} — {p.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="inc-loc">Location</label>
              <input id="inc-loc" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Sector 4 Junction" />
            </div>
            <div className="field">
              <label htmlFor="inc-prio">Priority</label>
              <select id="inc-prio" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="inc-due">Target Due Date</label>
              <input id="inc-due" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="inc-desc">Description</label>
              <input id="inc-desc" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Observed abnormal flow & acoustic spike" />
            </div>
            <div className="field field-end">
              <button type="submit" className="btn btn-primary">Create Incident</button>
            </div>
          </form>
        </div>
      )}

      {(isTech || canManage) && repairForm.incidentId && (
        <div className="card card-spaced">
          <div className="card-title">
            <span className="card-title-group">
              <Wrench size={17} color="var(--cyan)" /> Repair & Maintenance Update
            </span>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="rep-act">Repair Action</label>
              <input id="rep-act" value={repairForm.action} onChange={(e) => setRepairForm({ ...repairForm, action: e.target.value })} placeholder="Replaced gasket & sealed joint" />
            </div>
            <div className="field">
              <label htmlFor="rep-parts">Spare Parts Used</label>
              <input id="rep-parts" value={repairForm.partsUsed} onChange={(e) => setRepairForm({ ...repairForm, partsUsed: e.target.value })} placeholder="300mm flange seal" />
            </div>
            <div className="field">
              <label htmlFor="rep-notes">Inspection Notes</label>
              <input id="rep-notes" value={repairForm.notes} onChange={(e) => setRepairForm({ ...repairForm, notes: e.target.value })} placeholder="Pressure stabilized at 3.9 bar" />
            </div>
            <div className="field">
              <label htmlFor="rep-before">Before Photo (optional)</label>
              <input id="rep-before" type="file" accept="image/*" onChange={(e) => handlePhotoUpload('beforePhoto', e.target.files?.[0])} />
            </div>
            <div className="field">
              <label htmlFor="rep-after">After Photo (optional)</label>
              <input id="rep-after" type="file" accept="image/*" onChange={(e) => handlePhotoUpload('afterPhoto', e.target.files?.[0])} />
            </div>
            <div className="field field-end">
              <div className="header-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleRepairSubmit('accept')}>
                  Accept
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleRepairSubmit('progress')}>
                  In Progress
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleRepairSubmit('awaiting_parts')}>
                  Awaiting Parts
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => handleRepairSubmit('submit_completion')}>
                  Submit for Verification
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">Incidents & Maintenance Queue ({pagination.total})</div>
        {incidents.length === 0 ? (
          <div className="empty-state">No incidents found.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Incident</th>
                  <th>Pipeline</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Technician</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc) => (
                  <tr key={inc._id}>
                    <td className="cell-strong">{inc.incidentCode}</td>
                    <td>
                      <div className="cell-strong">{inc.title}</div>
                      <div className="cell-muted">{inc.location}</div>
                    </td>
                    <td>{inc.pipelineId?.pipelineCode || '—'}</td>
                    <td><StatusBadge value={inc.priority} /></td>
                    <td><StatusBadge value={inc.status} /></td>
                    <td>
                      {canManage && inc.status !== 'closed' ? (
                        <select
                          aria-label={`Assign technician to ${inc.incidentCode}`}
                          value={inc.assignedTechnicianId?._id || ''}
                          onChange={(e) => handleAssign(inc._id, e.target.value)}
                          style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 6, padding: '0.3rem 0.45rem' }}
                        >
                          <option value="">Unassigned</option>
                          {technicians.map((t) => (
                            <option key={t.id || t._id} value={t.id || t._id}>{t.name}</option>
                          ))}
                        </select>
                      ) : (
                        inc.assignedTechnicianId?.name || 'Unassigned'
                      )}
                    </td>
                    <td className="col-actions">
                      <div className="table-actions">
                        {inc.complaintId && (inc.complaintId.imageUrl || inc.complaintId.imageData || inc.complaintId.evidenceFile?.filename) && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEvidenceComplaint(inc.complaintId)}
                          >
                            <Eye size={13} /> Evidence
                          </button>
                        )}
                        {(inc.status === 'assigned' || inc.status === 'accepted' || inc.status === 'in_progress' || inc.status === 'awaiting_parts') && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setRepairForm({ ...repairForm, incidentId: inc._id })}
                          >
                            <Wrench size={13} /> Repair
                          </button>
                        )}
                        {canManage && inc.status === 'awaiting_verification' && (
                          <>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => handleVerify(inc._id, true)}>
                              <CheckCircle2 size={13} /> Approve
                            </button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => handleVerify(inc._id, false)}>
                              Reject
                            </button>
                          </>
                        )}
                        {canManage && inc.status === 'resolved' && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleClose(inc._id)}>
                            <UserCheck size={13} /> Close
                          </button>
                        )}
                      </div>
                    </td>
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
