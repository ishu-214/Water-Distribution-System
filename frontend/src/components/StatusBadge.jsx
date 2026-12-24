const VARIANT_MAP = {
  normal: 'success',
  active: 'success',
  online: 'success',
  resolved: 'success',
  published: 'success',
  none: 'success',
  warning: 'warning',
  low: 'info',
  medium: 'warning',
  acknowledged: 'info',
  investigating: 'warning',
  leak_suspected: 'warning',
  under_repair: 'warning',
  high: 'danger',
  critical: 'danger',
  open: 'danger',
  offline: 'danger',
  inactive: 'muted',
  false_positive: 'muted',
  draft: 'muted',
  archived: 'muted',
};

export default function StatusBadge({ value }) {
  const variant = VARIANT_MAP[value] || 'muted';
  return (
    <span className={`badge badge-${variant}`}>
      {String(value).replace(/_/g, ' ')}
    </span>
  );
}
