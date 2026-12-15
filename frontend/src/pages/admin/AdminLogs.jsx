import { useState } from 'react'
import { Activity, Search } from 'lucide-react'
import { useData } from '../../context/DataContext'

export default function AdminLogs() {
  const { getStore } = useData()
  const store = getStore()
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')

  const logs = store.activityLogs
    .filter(l => {
      if (roleFilter === 'all') return true
      const r = String(l.role || '').toUpperCase()
      if (roleFilter === 'admin') return r === 'SUPER_ADMIN' || r === 'ADMIN'
      if (roleFilter === 'manager') return r === 'MANAGER'
      if (roleFilter === 'employee') return r === 'EMPLOYEE'
      return true
    })
    .filter(l => !search.trim() || (l.actorName || '').toLowerCase().includes(search.toLowerCase()) || (l.action || '').toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Activity size={24} /> System Activity Logs</div>
          <div className="page-subtitle">Persistent Neon PostgreSQL audit trail of user and admin actions</div>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 300 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
          <input style={{ paddingLeft: 32, width: '100%' }} placeholder="Search actor or action..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>
          <option value="all">All Roles</option>
          <option value="employee">Employee</option>
          <option value="manager">Manager</option>
          <option value="admin">Admin</option>
        </select>
      </div>

      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Actor</th><th>Role</th><th>Action</th><th>Timestamp</th></tr></thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan="4" className="tbl-empty">No activity logs match your filter.</td></tr>
            ) : logs.map(l => (
              <tr key={l.id}>
                <td><strong>{l.actorName}</strong></td>
                <td><span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>{l.role}</span></td>
                <td>{l.action}</td>
                <td style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
                  {l.createdAt
                    ? new Date(l.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                    : (l.timestamp || '—')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
