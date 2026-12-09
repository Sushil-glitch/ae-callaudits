export default function MetricCard({ label, value, sub, icon: Icon, bgColor, fgColor }) {
  return (
    <div className="metric">
      <div className="metric-top">
        <span className="metric-label">{label}</span>
        <div className="metric-icon" style={{ background: bgColor, color: fgColor }}>
          <Icon size={18} />
        </div>
      </div>
      <div className="metric-value" style={{ color: fgColor }}>{value}</div>
      <div className="metric-sub">{sub}</div>
    </div>
  )
}
