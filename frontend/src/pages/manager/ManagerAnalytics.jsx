import { BarChart3, Download } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import PerformanceChart from '../../components/PerformanceChart'
import { calcPercentage } from '../../utils/helpers'
import { exportCsv, getDateOffset } from '../../services/mockStore'

export default function ManagerAnalytics() {
  const { getStore, getTeamSummary } = useData()
  const { addToast } = useToast()
  const store = getStore()
  const summary = getTeamSummary()

  function handleExport() {
    const rows = summary.map(s => ({
      Employee: s.name,
      Date: getDateOffset(0),
      SlotsDone: `${s.done}/${s.totalSlots}`,
      TotalCalls: s.calls,
      Answered: s.answered,
      PickRatePct: calcPercentage(s.answered, s.calls),
      Converted: s.converted,
      ConversionPct: calcPercentage(s.converted, s.answered),
      SalesPoints: s.sales,
    }))
    exportCsv(`team-report-${getDateOffset(0)}.csv`, rows)
    addToast('Team performance CSV exported.', 'success')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><BarChart3 size={24} /> Team Analytics &amp; Reports</div>
          <div className="page-subtitle">KPI benchmarks: Min Pick Rate {store.config.minPickRate}% &middot; Min Conversion {store.config.minConversionRate}%</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={handleExport}>
          <Download size={15} /> Export Team CSV
        </button>
      </div>

      <PerformanceChart summaries={summary} />

      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr><th>Employee</th><th>Slots</th><th>Total Calls</th><th>Pick Rate</th><th>Conversion</th><th>Sales Pts</th><th>KPI Status</th></tr>
          </thead>
          <tbody>
            {summary.map(s => {
              const pick = calcPercentage(s.answered, s.calls)
              const conv = calcPercentage(s.converted, s.answered)
              const meets = pick >= store.config.minPickRate && conv >= store.config.minConversionRate
              return (
                <tr key={s.userId}>
                  <td><strong>{s.name}</strong></td>
                  <td>{s.done}/{s.totalSlots}</td>
                  <td>{s.calls}</td>
                  <td>{pick}%</td>
                  <td>{conv}%</td>
                  <td>{s.sales}</td>
                  <td>
                    <span className={`badge ${meets ? 'badge-done' : 'badge-warning'}`}>
                      {meets ? 'On Target' : 'Below Benchmark'}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
