export default function PerformanceChart({ summaries }) {
  const maxVal = Math.max(...summaries.map(s => s.calls), 1)
  const colors = ['#2563eb', '#f97316']

  return (
    <div className="chart-card">
      <h3>Calls Performance — Today</h3>
      {summaries.map((s, i) => {
        const c = colors[i % 2]
        return (
          <div key={s.name}>
            <div className="bar-row">
              <span className="bar-label">{s.name} — Calls</span>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${(s.calls / maxVal) * 100}%`, background: c }}>
                  <span>{s.calls}</span>
                </div>
              </div>
            </div>
            <div className="bar-row">
              <span className="bar-label">Answered</span>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${(s.answered / maxVal) * 100}%`, background: c, opacity: 0.7 }}>
                  <span>{s.answered}</span>
                </div>
              </div>
            </div>
            <div className="bar-row">
              <span className="bar-label">Converted</span>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${(s.converted / maxVal) * 100}%`, background: '#059669' }}>
                  <span>{s.converted}</span>
                </div>
              </div>
            </div>
            {i < summaries.length - 1 && <div style={{ height: 16 }} />}
          </div>
        )
      })}
    </div>
  )
}
