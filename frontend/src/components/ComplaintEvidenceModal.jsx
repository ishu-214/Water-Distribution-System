import { useEffect, useState } from 'react';
import { Image as ImageIcon, X } from 'lucide-react';
import api from '../api/client';

export default function ComplaintEvidenceModal({ complaint, onClose }) {
  const [objectUrl, setObjectUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!complaint?._id) return undefined;
    let active = true;
    let createdUrl = '';

    setLoading(true);
    setError('');
    setObjectUrl('');

    api
      .get(`/complaints/${complaint._id}/evidence`, { responseType: 'blob' })
      .then((res) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(res.data);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.error || 'Failed to load complaint evidence image.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [complaint?._id]);

  if (!complaint) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="card modal-card"
        style={{ maxWidth: 640, borderColor: 'var(--border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ImageIcon size={18} color="var(--cyan)" />
            <span>Complaint Evidence &mdash; {complaint.complaintCode}</span>
          </div>
          <button type="button" className="sidebar-toggle-btn" onClick={onClose} aria-label="Close evidence">
            <X size={16} />
          </button>
        </div>

        <div style={{ marginBottom: '0.85rem' }}>
          <div className="cell-strong">{complaint.title}</div>
          <div className="cell-muted">
            {complaint.location} &middot; {complaint.address}
          </div>
        </div>

        {loading && <div className="empty-state">Loading uploaded evidence image...</div>}
        {error && <div className="error-banner">{error}</div>}
        {!loading && !error && objectUrl && (
          <div
            style={{
              background: 'var(--bg)',
              border: '1px solid var(--border)',
              borderRadius: '0.6rem',
              padding: '0.5rem',
              textAlign: 'center',
            }}
          >
            <img
              src={objectUrl}
              alt={`Evidence for ${complaint.complaintCode}`}
              loading="lazy"
              decoding="async"
              style={{ maxWidth: '100%', maxHeight: '60vh', borderRadius: '0.45rem', objectFit: 'contain' }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
