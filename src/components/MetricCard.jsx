import { useEffect, useState } from 'react'
import { TrendingUp, TrendingDown } from 'lucide-react'

function Sparkline({ points = [12, 18, 15, 24, 21, 28, 32], color = '#2563EB' }) {
  const w = 78
  const h = 28
  const min = Math.min(...points)
  const max = Math.max(...points)
  const range = max - min || 1
  const coords = points.map((p, i) => {
    const x = (i / Math.max(points.length - 1, 1)) * w
    const y = h - 4 - ((p - min) / range) * (h - 8)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ flexShrink: 0 }}>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  )
}

export default function MetricCard({
  label,
  value,
  sub,
  icon: Icon,
  bgColor = 'var(--primary-subtle)',
  fgColor = 'var(--primary)',
  delta = null,
  sparkline = [18, 22, 19, 27, 25, 31, 34],
}) {
  const numericTarget = typeof value === 'number' ? value : null
  const [displayVal, setDisplayVal] = useState(numericTarget !== null ? 0 : value)

  useEffect(() => {
    if (numericTarget === null) {
      setDisplayVal(value)
      return
    }
    let frame = 0
    const totalFrames = 18
    const timer = setInterval(() => {
      frame++
      const progress = Math.min(1, frame / totalFrames)
      setDisplayVal(Math.round(numericTarget * progress))
      if (frame >= totalFrames) clearInterval(timer)
    }, 16)
    return () => clearInterval(timer)
  }, [numericTarget, value])

  const isPositive = delta && !String(delta).startsWith('-')

  return (
    <div className="metric">
      <div className="metric-top">
        <span className="metric-label">{label}</span>
        {Icon && (
          <div className="metric-icon" style={{ background: bgColor, color: fgColor }}>
            <Icon size={18} strokeWidth={1.6} />
          </div>
        )}
      </div>

      <div className="metric-body-row">
        <div className="metric-value tabular">{displayVal}</div>
        {sparkline && <Sparkline points={sparkline} color={fgColor} />}
      </div>

      <div className="metric-sub">
        {delta !== null && (
          <span className={`delta-pill ${isPositive ? 'up' : 'down'}`}>
            {isPositive ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {delta}
          </span>
        )}
        <span>{sub}</span>
      </div>
    </div>
  )
}
