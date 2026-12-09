import { useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { getDateOffset } from '../../services/mockStore'

export default function AdminAudits() {
  const { getStore } = useData()
  const store = getStore()

  const [dateFilter, setDateFilter] = useState(getDateOffset(0))
  const [teamFilter, setTeamFilter] = useState('all')

  const employees = store.users.filter(u => (u.role === 'EMPLOYEE' || u.role === 'employee') && (teamFilter === 'all' || u.teams?.[0]?.id === teamFilter || u.teamId === teamFilter))
  const rows = []
  employees.forEach(emp => {
    const rec = store.audits[`${emp.id}_${dateFilter}`]
    const team = emp.teams?.[0] || store.teams.find(t => t.id === emp.teamId)
    store.config.slots.forEach(slot => {
      const sd = rec?.slots?.[slot.id] || { status: 'pending', data: {} }
      rows.push({
        empName: emp.name,
        teamName: team?.name || '—',
        slotLabel: slot.label,
        status: sd.status,
        calls: sd.data?.totalCalls || 0,
        answered: sd.data?.answered || 0,
        converted: sd.data?.converted || 0,
        sales: sd.data?.salesPoints || 0,
      })
    })
  })

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><ClipboardList size={24} /> Company-Wide Audit Monitoring</div>
          <div className="page-subtitle">Inspect audit compliance across all teams and dates</div>
        </div>
      </div>

      <div className="filter-bar">
        <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} />
        <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)}>
          <option value="all">All Teams</option>
          {store.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>

      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Employee</th><th>Team</th><th>Slot</th><th>Status</th><th>Calls</th><th>Answered</th><th>Converted</th><th>Sales Pts</th></tr></thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan="8" className="tbl-empty">No employees in selected team.</td></tr>
            ) : rows.map((r, i) => (
              <tr key={i}>
                <td><strong>{r.empName}</strong></td>
                <td>{r.teamName}</td>
                <td>{r.slotLabel}</td>
                <td><span className={`status-badge ${r.status}`}>{r.status}</span></td>
                <td>{r.calls}</td>
                <td>{r.answered}</td>
                <td>{r.converted}</td>
                <td>{r.sales}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
