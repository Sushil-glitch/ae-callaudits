import { FileText, Download } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { exportCsv, getDateOffset } from '../../services/mockStore'
import { calcPercentage } from '../../utils/helpers'

export default function AdminReports() {
  const { getStore, getTeamSummary } = useData()
  const { addToast } = useToast()
  const store = getStore()
  const summary = getTeamSummary()

  function handleExportSummary() {
    const rows = summary.map(s => ({
      Date: getDateOffset(0),
      Employee: s.name,
      Calls: s.calls,
      Answered: s.answered,
      PickRatePct: calcPercentage(s.answered, s.calls),
      Converted: s.converted,
      ConversionPct: calcPercentage(s.converted, s.answered),
      Unanswered: s.unanswered,
      SalesPoints: s.sales,
      SlotsDone: `${s.done}/${s.totalSlots}`,
    }))
    exportCsv(`auditflow-org-report-${getDateOffset(0)}.csv`, rows)
    addToast('Organization CSV report downloaded.', 'success')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><FileText size={24} /> Organization Reports &amp; CSV Export</div>
          <div className="page-subtitle">Export daily audit summaries for executive reporting</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={handleExportSummary}>
          <Download size={15} /> Download CSV Report
        </button>
      </div>

      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr><th>Employee</th><th>Team</th><th>Slots</th><th>Total Calls</th><th>Pick Rate</th><th>Conversion</th><th>Sales Points</th></tr>
          </thead>
          <tbody>
            {summary.map(s => {
              const team = store.teams.find(t => t.id === s.teamId)
              return (
                <tr key={s.userId}>
                  <td><strong>{s.name}</strong></td>
                  <td>{team?.name || '—'}</td>
                  <td>{s.done}/{s.totalSlots}</td>
                  <td>{s.calls}</td>
                  <td>{calcPercentage(s.answered, s.calls)}%</td>
                  <td>{calcPercentage(s.converted, s.answered)}%</td>
                  <td>{s.sales}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
