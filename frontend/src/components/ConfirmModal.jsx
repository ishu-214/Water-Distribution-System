import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmModal({
  isOpen,
  title,
  subjectLabel = 'Zone',
  subjectName,
  warningText = 'This action cannot be undone.',
  confirmLabel = 'Delete',
  loading = false,
  error = '',
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <div className="modal-warning-icon">
              <AlertTriangle size={20} />
            </div>
            <h2 id="confirm-modal-title" className="modal-title">
              {title}
            </h2>
          </div>
          <button
            type="button"
            className="sidebar-toggle-btn"
            aria-label="Close confirmation dialog"
            disabled={loading}
            onClick={onCancel}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {subjectName && (
            <p className="modal-subject">
              {subjectLabel}: <strong>{subjectName}</strong>
            </p>
          )}
          <p className="modal-warning-text">{warningText}</p>
          {error && <div className="error-banner" style={{ marginTop: '0.85rem', marginBottom: 0 }}>{error}</div>}
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={loading}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger-solid"
            disabled={loading}
            onClick={onConfirm}
          >
            {loading ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
