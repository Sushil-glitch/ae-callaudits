import { useState } from 'react'
import { ClipboardList, Search } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { getDateOffset } from '../../services/mockStore'

export default function AdminAudits() {
  const { getStore } = useData()
  const store = getStore()

  const [dateFilter, setDateFilter] = useState(getDateOffset(0))
  const [teamFilter, setTeamFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')

  const employees = store.users
    .filter(u => (u.role === 'EMPLOYEE' || u.role === 'employee'))
    .filter(u => teamFilter === 'all' || u.teams?.some(t => t.id === teamFilter) || u.teamId === teamFilter)
    .filter(u => !search.trim() || (u.name || '').toLowerCase().includes(search.toLowerCase()) || (u.email || '').toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => Number(Boolean(a.isHidden)) - Number(Boolean(b.isHidden)))

  const rows = []
  employees.forEach(emp => {
    const rec = store.audits[`${emp.id}_${dateFilter}`]
    const teamLabel = (emp.teams || []).map(t => t.name).join(', ') || store.teams.find(t => t.id === emp.teamId)?.name || '—'
    store.config.slots.forEach(slot => {
      const sd = rec?.slots?.[slot.id] || { status: 'pending', data: {} }
      if (statusFilter !== 'all' && sd.status !== statusFilter) return
      rows.push({
        empName: emp.name,
        teamName: teamLabel,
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
        <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 260 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
          <input style={{ paddingLeft: 32, width: '100%' }} placeholder="Search employee..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} />
        <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)}>
          <option value="all">All Teams</option>
          {store.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="missed">Missed</option>
          <option value="pending">Pending</option>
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
