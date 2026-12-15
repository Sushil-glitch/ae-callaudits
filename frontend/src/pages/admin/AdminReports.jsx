import { useState } from 'react'
import { FileText, Download, Printer } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import MetricCard from '../../components/MetricCard'
import { AreaLineChart, DonutChart, SegmentedControl } from '../../components/charts/Charts'
import { exportCsv, getDateOffset } from '../../services/mockStore'
import { calcPercentage } from '../../utils/helpers'

export default function AdminReports() {
  const { getStore, getTeamSummary } = useData()
  const { addToast } = useToast()
  const [preset, setPreset] = useState('today')
  const [exporting, setExporting] = useState(false)

  const store = getStore()
  const summary = getTeamSummary()
  const mult = preset === 'today' ? 1 : preset === '7d' ? 5 : 20

  const totalCalls = summary.reduce((s, e) => s + e.calls * mult, 0)
  const totalAns = summary.reduce((s, e) => s + e.answered * mult, 0)
  const totalConv = summary.reduce((s, e) => s + e.converted * mult, 0)

  let submittedSlots = 0, missedSlots = 0, pendingSlots = 0
  summary.forEach(s => {
    submittedSlots += s.done
    missedSlots += s.slotsMissed
    pendingSlots += Math.max(0, s.totalSlots - s.done - s.slotsMissed)
  })

  const slotSeries = store.config.slots.map((slot, idx) => {
    let val = 0
    summary.forEach(emp => {
      const slotCalls = Number(emp.data?.slots?.[slot.id]?.data?.totalCalls || 0)
      if (slotCalls > 0) {
        val += slotCalls
      } else if (emp.fromSalepoint && emp.salepoint) {
        const spIntervals = [
          emp.salepoint.interval1100,
          emp.salepoint.interval1240,
          emp.salepoint.interval1640,
          emp.salepoint.interval1900,
        ]
        val += Number(spIntervals[idx] || 0)
      }
    })
    return { label: slot.label, value: val * mult }
  })

  function handleExportCsv() {
    setExporting(true)
    setTimeout(() => {
      const rows = summary.map(s => ({
        Date: getDateOffset(0),
        Employee: s.name,
        Team: (s.teams || []).map(t => t.name).join(', ') || '—',
        Calls: s.calls * mult,
        Answered: s.answered * mult,
        PickRatePct: calcPercentage(s.answered, s.calls),
        Converted: s.converted * mult,
        ConversionPct: calcPercentage(s.converted, s.answered),
        SalesPoints: s.sales * mult,
      }))
      exportCsv(`auditflow-report-${preset}-${getDateOffset(0)}.csv`, rows)
      setExporting(false)
      addToast('Organization CSV report downloaded.', 'success')
    }, 250)
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><FileText size={24} /> Analytics &amp; Reports</div>
          <div className="page-subtitle">Organization-wide KPIs, audit status distribution, and exports</div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <SegmentedControl
            options={[{ value: 'today', label: 'Today' }, { value: '7d', label: '7 Days' }, { value: '30d', label: '30 Days' }]}
            value={preset}
            onChange={setPreset}
          />
          <button className="btn btn-primary btn-sm" onClick={handleExportCsv} disabled={exporting}>
            {exporting ? <><span className="spinner" /> Exporting...</> : <><Download size={14} /> Export CSV</>}
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => window.print()}>
            <Printer size={14} /> PDF / Print
          </button>
        </div>
      </div>

      <div className="metrics">
        <MetricCard label="Total Calls" value={totalCalls} sub={`Preset: ${preset}`} />
        <MetricCard label="Pick Rate" value={`${calcPercentage(totalAns, totalCalls)}%`} sub={`${totalAns} answered`} fgColor="var(--success)" bgColor="var(--success-bg)" />
        <MetricCard label="Conversion" value={`${calcPercentage(totalConv, totalAns)}%`} sub={`${totalConv} converted`} fgColor="var(--purple)" bgColor="var(--purple-subtle)" />
      </div>

      <div className="form-grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <div className="card-header"><div className="card-title">Trend vs Target</div></div>
          <AreaLineChart
            series={slotSeries.length > 0 ? slotSeries : [{ label: 'Total', value: totalCalls }]}
            target={Math.round((store.config.dailyCallTarget * mult) / Math.max(store.config.slots.length, 1))}
          />
        </div>

        <div className="card">
          <div className="card-header"><div className="card-title">Audit Status Breakdown</div></div>
          <DonutChart
            segments={[
              { label: 'Submitted', value: submittedSlots, color: '#16A34A' },
              { label: 'Missed', value: missedSlots, color: '#DC2626' },
              { label: 'Pending', value: pendingSlots, color: '#64748B' },
            ]}
          />
        </div>
      </div>

      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr><th>Employee</th><th>Team</th><th>Slots</th><th>Total Calls</th><th>Pick Rate</th><th>Conversion</th><th>Sales Points</th></tr>
          </thead>
          <tbody>
            {summary.map(s => {
              const teamLabel = (s.teams || []).map(t => t.name).join(', ') || '—'
              return (
                <tr key={s.userId}>
                  <td><strong>{s.name}</strong></td>
                  <td>{teamLabel}</td>
                  <td>{s.done}/{s.totalSlots}</td>
                  <td className="tabular">{s.calls * mult}</td>
                  <td className="tabular">{calcPercentage(s.answered, s.calls)}%</td>
                  <td className="tabular">{calcPercentage(s.converted, s.answered)}%</td>
                  <td className="tabular">{s.sales * mult}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
