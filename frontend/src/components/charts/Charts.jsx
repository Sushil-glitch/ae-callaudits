import { useState } from 'react'

export const CHART_PALETTE = ['#2563EB', '#6366F1', '#0D9488', '#F59E0B', '#E11D48']

export function SegmentedControl({ options, value, onChange }) {
  return (
    <div className="segmented" role="tablist">
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          className={`seg-btn ${value === opt.value ? 'active' : ''}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

export function ProgressRing({ value = 0, max = 100, size = 120, strokeWidth = 10, label = 'Target' }) {
  const pct = Math.min(100, Math.max(0, max ? Math.round((value / max) * 100) : 0))
  const r = (size - strokeWidth) / 2
  const circ = 2 * Math.PI * r
  const offset = circ - (pct / 100) * circ

  return (
    <div style={{ position: 'relative', width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id="afRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={strokeWidth} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#afRingGrad)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.5s ease-out' }}
        />
      </svg>
      <div style={{ position: 'absolute', textAlign: 'center' }}>
        <div className="tabular" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.1 }}>{pct}%</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>{label}</div>
      </div>
    </div>
  )
}

export function BarChart({ items = [], height = 210 }) {
  const [hovered, setHovered] = useState(null)
  const maxVal = Math.max(...items.flatMap(i => [i.calls || 0, i.answered || 0, i.converted || 0]), 10)
  const svgW = Math.max(640, items.length * 80 + 48)
  const plotW = svgW - 64

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ overflowX: 'auto' }}>
        <svg viewBox={`0 0 ${svgW} ${height}`} style={{ width: items.length > 7 ? `${svgW}px` : '100%', height: 'auto', display: 'block', minWidth: '100%' }}>
          <defs>
            <linearGradient id="barBlue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <linearGradient id="barIndigo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
            <linearGradient id="barTeal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2DD4BF" />
              <stop offset="100%" stopColor="#0D9488" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((t, idx) => {
            const y = height - 32 - t * (height - 52)
            return (
              <g key={idx}>
                <line x1="36" y1={y} x2={svgW - 16} y2={y} stroke="var(--border)" strokeDasharray="3 3" strokeOpacity="0.7" />
                <text x="6" y={y + 4} fill="var(--text-muted)" fontSize="10" className="tabular">
                  {Math.round(maxVal * t)}
                </text>
              </g>
            )
          })}

          {items.map((item, idx) => {
            const groupW = plotW / Math.max(items.length, 1)
            const barW = Math.min(24, Math.max(10, groupW * 0.22))
            const totalBarsW = barW * 3 + 12
            const gx = 48 + idx * groupW + Math.max(0, (groupW - totalBarsW) / 2)
            const label = (item.name || '').length > 10 ? `${item.name.slice(0, 9)}…` : (item.name || '')
            const bars = [
              { key: 'Calls', val: item.calls || 0, fill: 'url(#barBlue)' },
              { key: 'Answered', val: item.answered || 0, fill: 'url(#barIndigo)' },
              { key: 'Converted', val: item.converted || 0, fill: 'url(#barTeal)' },
            ]
            return (
              <g key={`${item.name}_${idx}`} onMouseEnter={() => setHovered(item)} onMouseLeave={() => setHovered(null)}>
                {bars.map((b, bi) => {
                  const bh = Math.max(4, (b.val / maxVal) * (height - 52))
                  const bx = gx + bi * (barW + 6)
                  const by = height - 32 - bh
                  return (
                    <g key={b.key}>
                      <rect x={bx} y={by} width={barW} height={bh} rx="5" fill={b.fill} style={{ transition: 'height 0.35s ease, y 0.35s ease' }} />
                      <text x={bx + barW / 2} y={by - 5} textAnchor="middle" fill="var(--text-secondary)" fontSize="10" fontWeight="700" className="tabular">
                        {b.val}
                      </text>
                    </g>
                  )
                })}
                <text x={gx + totalBarsW / 2} y={height - 10} textAnchor="middle" fill="var(--text)" fontSize="11" fontWeight="700">
                  {label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'var(--text-secondary)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#2563EB' }} /> Calls</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#6366F1' }} /> Answered</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: '#0D9488' }} /> Converted</span>
        </div>
        {hovered && (
          <div className="badge badge-primary tabular">
            {hovered.name}: {hovered.calls} calls &middot; {hovered.answered} ans &middot; {hovered.converted} conv
          </div>
        )}
      </div>
    </div>
  )
}

export function AreaLineChart({ series = [], target = 100, height = 190 }) {
  const [hoverIdx, setHoverIdx] = useState(null)
  const w = 640
  const padL = 40
  const padR = 20
  const padT = 18
  const padB = 28
  const maxVal = Math.max(...series.map(s => s.value), target, 10)
  const plotW = w - padL - padR
  const plotH = height - padT - padB

  const pts = series.map((s, i) => {
    const x = padL + (i / Math.max(series.length - 1, 1)) * plotW
    const y = padT + plotH - (s.value / maxVal) * plotH
    return { x, y, ...s }
  })

  const pathD = pts.length
    ? pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
    : ''
  const areaD = pts.length
    ? `${pathD} L ${pts[pts.length - 1].x.toFixed(1)} ${padT + plotH} L ${pts[0].x.toFixed(1)} ${padT + plotH} Z`
    : ''
  const targetY = padT + plotH - (target / maxVal) * plotH

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${w} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <defs>
          <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        <line x1={padL} y1={targetY} x2={w - padR} y2={targetY} stroke="#F59E0B" strokeDasharray="5 4" strokeWidth="1.5" />
        <text x={w - padR} y={targetY - 5} textAnchor="end" fill="#D97706" fontSize="10" fontWeight="700">
          Target: {target}
        </text>

        {areaD && <path d={areaD} fill="url(#areaFill)" />}
        {pathD && <path d={pathD} fill="none" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}

        {pts.map((p, i) => (
          <g key={i} onMouseEnter={() => setHoverIdx(i)} onMouseLeave={() => setHoverIdx(null)}>
            <circle cx={p.x} cy={p.y} r={hoverIdx === i ? 6 : 4} fill="#2563EB" stroke="var(--surface)" strokeWidth="2" />
            <text x={p.x} y={height - 8} textAnchor="middle" fill="var(--text-muted)" fontSize="10.5">
              {p.label}
            </text>
          </g>
        ))}
      </svg>

      {hoverIdx !== null && pts[hoverIdx] && (
        <div className="badge badge-info tabular" style={{ marginTop: 8 }}>
          {pts[hoverIdx].label}: {pts[hoverIdx].value} calls
        </div>
      )}
    </div>
  )
}

export function DonutChart({ segments = [], size = 156 }) {
  const [active, setActive] = useState(null)
  const total = segments.reduce((s, x) => s + x.value, 0)
  const r = 56
  const circ = 2 * Math.PI * r
  let acc = 0

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg width={size} height={size} viewBox="0 0 156 156" style={{ transform: 'rotate(-90deg)' }}>
          <circle cx="78" cy="78" r={r} fill="none" stroke="var(--border)" strokeWidth="18" />
          {total > 0 && segments.map((seg, i) => {
            const len = (seg.value / total) * circ
            const dashOffset = -acc
            acc += len
            return (
              <circle
                key={seg.label}
                cx="78"
                cy="78"
                r={r}
                fill="none"
                stroke={seg.color || CHART_PALETTE[i % CHART_PALETTE.length]}
                strokeWidth={active === i ? 21 : 18}
                strokeDasharray={`${len} ${circ - len}`}
                strokeDashoffset={dashOffset}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                style={{ transition: 'stroke-width 0.15s ease', cursor: 'pointer' }}
              />
            )
          })}
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <div className="tabular" style={{ fontSize: 24, fontWeight: 800 }}>{total}</div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>Total Slots</div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minWidth: 160 }}>
        {segments.map((seg, i) => {
          const pct = total ? Math.round((seg.value / total) * 100) : 0
          return (
            <div
              key={seg.label}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 10px',
                borderRadius: 8,
                background: active === i ? 'var(--surface-subtle)' : 'transparent',
                fontSize: 13,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: seg.color || CHART_PALETTE[i % CHART_PALETTE.length] }} />
                {seg.label}
              </span>
              <span className="tabular" style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>
                {seg.value} ({pct}%)
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
