import { useState } from 'react'
import { BarChart3, Phone, CheckCircle, Target, Award } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import MetricCard from '../../components/MetricCard'
import { calcPercentage } from '../../utils/helpers'
import { getDateOffset } from '../../services/mockStore'

export default function EmployeeAnalytics() {
  const { user } = useAuth()
  const { getStore } = useData()
  const [range, setRange] = useState('all')
  const store = getStore()

  const byDate = new Map()
  Object.values(store.audits)
    .filter(a => a.userId === user.id)
    .forEach(rec => {
      let calls = 0, answered = 0, converted = 0, sales = 0
      store.config.slots.forEach(s => {
        const sd = rec.slots[s.id]
        if (sd?.status === 'submitted') {
          calls += Number(sd.data.totalCalls || 0)
          answered += Number(sd.data.answered || 0)
          converted += Number(sd.data.converted || 0)
          sales += Number(sd.data.salesPoints || 0)
        }
      })
      byDate.set(rec.date, { date: rec.date, calls, answered, converted, sales })
    })

  ;(store.myWorkbook?.history || []).forEach(wb => {
    const cur = byDate.get(wb.date)
    if (!cur || (cur.calls === 0 && wb.calls > 0)) {
      byDate.set(wb.date, {
        date: wb.date,
        calls: Number(wb.calls || 0),
        answered: Number(wb.answered || 0),
        converted: Number(wb.converted || 0),
        sales: cur?.sales || 0,
      })
    }
  })

  const minDate = range === '7d' ? getDateOffset(-6) : range === '30d' ? getDateOffset(-29) : null
  const dailyStats = Array.from(byDate.values())
    .filter(d => !minDate || d.date >= minDate)
    .sort((a, b) => a.date.localeCompare(b.date))

  const totals = dailyStats.reduce((acc, d) => ({
    calls: acc.calls + d.calls,
    answered: acc.answered + d.answered,
    converted: acc.converted + d.converted,
    sales: acc.sales + d.sales,
  }), { calls: 0, answered: 0, converted: 0, sales: 0 })

  const activeDays = dailyStats.filter(d => d.calls > 0).length
  const maxCalls = Math.max(...dailyStats.map(d => d.calls), 1)
  const pickRate = calcPercentage(totals.answered, totals.calls)
  const convRate = calcPercentage(totals.converted, totals.answered)

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><BarChart3 size={24} /> Personal Analytics</div>
          <div className="page-subtitle">Cumulative performance vs organization KPI benchmarks</div>
        </div>
        <select style={{ width: 'auto' }} value={range} onChange={e => setRange(e.target.value)}>
          <option value="all">All Time</option>
          <option value="30d">Last 30 Days</option>
          <option value="7d">Last 7 Days</option>
        </select>
      </div>

      <div className="metrics">
        <MetricCard label="Lifetime Calls" value={totals.calls} sub={`${activeDays} active days`} icon={Phone} bgColor="var(--primary-subtle)" fgColor="var(--primary)" />
        <MetricCard
          label="Pick Rate"
          value={`${pickRate}%`}
          sub={`Target: ${store.config.minPickRate}% (${pickRate >= store.config.minPickRate ? 'On Target' : 'Below Target'})`}
          icon={CheckCircle}
          bgColor="var(--green-subtle)"
          fgColor="var(--green)"
        />
        <MetricCard
          label="Conversion Rate"
          value={`${convRate}%`}
          sub={`Target: ${store.config.minConversionRate}% (${convRate >= store.config.minConversionRate ? 'On Target' : 'Below Target'})`}
          icon={Target}
          bgColor="var(--purple-subtle)"
          fgColor="var(--purple)"
        />
        <MetricCard label="Sales Points" value={totals.sales} sub="Total earned" icon={Award} bgColor="var(--amber-subtle)" fgColor="var(--amber)" />
      </div>

      <div className="chart-card">
        <h3>Daily Call Volume &amp; Conversions</h3>
        {dailyStats.length === 0 ? (
          <div className="empty-state">No submitted audit data yet.</div>
        ) : dailyStats.map(d => (
          <div key={d.date} style={{ marginBottom: 14 }}>
            <div className="bar-row">
              <span className="bar-label">{d.date} Calls</span>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{
                    width: d.calls > 0 ? `${Math.max((d.calls / maxCalls) * 100, 6)}%` : '28px',
                    background: d.calls > 0 ? 'var(--primary)' : 'var(--text-muted)',
                    opacity: d.calls > 0 ? 1 : 0.45,
                  }}
                >
                  {d.calls}
                </div>
              </div>
            </div>
            <div className="bar-row">
              <span className="bar-label">Converted</span>
              <div className="bar-track">
                <div
                  className="bar-fill"
                  style={{
                    width: d.converted > 0 ? `${Math.max((d.converted / maxCalls) * 100, 6)}%` : '28px',
                    background: d.converted > 0 ? 'var(--green)' : 'var(--text-muted)',
                    opacity: d.converted > 0 ? 1 : 0.45,
                  }}
                >
                  {d.converted}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
