export default function StatCard({ label, value, subtext, color, icon: Icon }) {
  return (
    <div className="card card-hover stat-card">
      <div className="stat-card-top">
        <div>
          <div className="stat-label">{label}</div>
          <div className="stat-value" style={color ? { color } : undefined}>
            {value}
          </div>
        </div>
        {Icon && (
          <div
            className="stat-icon"
            style={color ? { color, borderColor: `${color}44`, background: `${color}18` } : undefined}
          >
            <Icon size={20} />
          </div>
        )}
      </div>
      {subtext && <div className="stat-subtext">{subtext}</div>}
    </div>
  );
}
