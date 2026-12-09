import { useState } from 'react'
import { BarChart, SegmentedControl } from './charts/Charts'

const PERIODS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]

export default function PerformanceChart({ summaries = [] }) {
  const [period, setPeriod] = useState('today')
  const mult = period === 'today' ? 1 : period === 'week' ? 5 : 20

  const scaled = summaries.map(s => ({
    name: s.name,
    calls: (s.calls || 0) * mult,
    answered: (s.answered || 0) * mult,
    converted: (s.converted || 0) * mult,
  }))

  return (
    <div className="chart-card">
      <div className="card-header">
        <div className="card-title">Calls Performance &mdash; {period === 'today' ? 'Today' : period === 'week' ? 'This Week (Est.)' : 'This Month (Est.)'}</div>
        <SegmentedControl options={PERIODS} value={period} onChange={setPeriod} />
      </div>
      <BarChart items={scaled} />
    </div>
  )
}
