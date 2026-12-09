import { Link } from 'react-router-dom'
import { Shield, Users, Phone, AlertTriangle, Activity, ArrowRight } from 'lucide-react'
import { useData } from '../context/DataContext'
import MetricCard from '../components/MetricCard'
import PerformanceChart from '../components/PerformanceChart'
import { formatDate } from '../utils/helpers'

export default function SuperAdminDashboard() {
  const { getStore, getTeamSummary } = useData()
  const store = getStore()
  const summary = getTeamSummary()

  const totalCalls = summary.reduce((s, e) => s + e.calls, 0)
  const openEscalations = store.escalations.filter(e => e.status === 'Open').length

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Shield size={24} /> Organization Dashboard</div>
          <div className="page-subtitle">{formatDate()} &middot; {store.config.companyName}</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link to="/admin/users" className="btn btn-outline btn-sm">Manage Users</Link>
          <Link to="/admin/reports" className="btn btn-primary btn-sm">Reports &amp; CSV <ArrowRight size={14} /></Link>
        </div>
      </div>

      <div className="metrics">
        <MetricCard label="Active Users" value={store.users.filter(u => u.status === 'active').length} sub={`${store.teams.length} teams`} icon={Users} bgColor="var(--primary-subtle)" fgColor="var(--primary)" />
        <MetricCard label="Company Calls Today" value={totalCalls} sub={`Target: ${store.config.dailyCallTarget}`} icon={Phone} bgColor="var(--green-subtle)" fgColor="var(--green)" />
        <MetricCard label="Open Escalations" value={openEscalations} sub={`${store.escalations.length} total`} icon={AlertTriangle} bgColor="var(--red-subtle)" fgColor="var(--red)" />
        <MetricCard label="Audit Logs" value={store.activityLogs.length} sub="Tracked actions" icon={Activity} bgColor="var(--cyan-subtle)" fgColor="var(--cyan)" />
      </div>

      <PerformanceChart summaries={summary} />

      <div className="card">
        <div className="card-header">
          <div className="card-title"><Activity size={17} /> Recent Activity</div>
          <Link to="/admin/logs" className="btn btn-ghost btn-xs">View All</Link>
        </div>
        <div className="tbl-wrap" style={{ border: 'none', boxShadow: 'none' }}>
          <table className="tbl">
            <thead><tr><th>Actor</th><th>Role</th><th>Action</th><th>Time</th></tr></thead>
            <tbody>
              {store.activityLogs.slice(0, 6).map(l => (
                <tr key={l.id}>
                  <td><strong>{l.actorName}</strong></td>
                  <td><span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>{l.role}</span></td>
                  <td>{l.action}</td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>{l.timestamp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
