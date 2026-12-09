import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Shield, Users, Phone, AlertTriangle, Activity, ArrowRight, Sliders, FileText, Cpu } from 'lucide-react'
import { useData } from '../context/DataContext'
import MetricCard from '../components/MetricCard'
import { AreaLineChart, SegmentedControl } from '../components/charts/Charts'
import { formatDate } from '../utils/helpers'

export default function SuperAdminDashboard() {
  const { getStore, getTeamSummary } = useData()
  const [compare, setCompare] = useState('current')
  const store = getStore()
  const summary = getTeamSummary()

  const totalCalls = summary.reduce((s, e) => s + e.calls, 0)
  const openEscalations = store.escalations.filter(e => e.status === 'Open').length

  const trendSeries = compare === 'current'
    ? [
        { label: 'Mon', value: 118 },
        { label: 'Tue', value: 132 },
        { label: 'Wed', value: 126 },
        { label: 'Thu', value: 148 },
        { label: 'Fri', value: totalCalls || 135 },
      ]
    : [
        { label: 'Mon', value: 102 },
        { label: 'Tue', value: 114 },
        { label: 'Wed', value: 119 },
        { label: 'Thu', value: 128 },
        { label: 'Fri', value: 134 },
      ]

  const quickTiles = [
    { to: '/admin/users', icon: Users, label: 'Users & Teams', desc: `${store.users.length} accounts`, color: 'var(--primary)' },
    { to: '/admin/config', icon: Sliders, label: 'KPI & Timing', desc: `${store.config.slots.length} daily slots`, color: 'var(--purple)' },
    { to: '/admin/reports', icon: FileText, label: 'Reports & CSV', desc: 'Export compliance', color: 'var(--success)' },
    { to: '/admin/automation', icon: Cpu, label: 'Automation', desc: `${store.automations.filter(a => a.enabled).length} active rules`, color: 'var(--info)' },
  ]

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
        <MetricCard label="Active Users" value={store.users.filter(u => u.status === 'active').length} delta="+1" sub={`${store.teams.length} teams`} icon={Users} bgColor="var(--primary-subtle)" fgColor="var(--primary)" sparkline={[3, 3, 3, 4, 4, 4, store.users.length]} />
        <MetricCard label="Company Calls" value={totalCalls} delta="+9%" sub={`Target: ${store.config.dailyCallTarget}`} icon={Phone} bgColor="var(--success-bg)" fgColor="var(--success)" sparkline={[102, 118, 126, 132, 148, 140, totalCalls || 135]} />
        <MetricCard label="Open Escalations" value={openEscalations} sub={`${store.escalations.length} total`} icon={AlertTriangle} bgColor="var(--error-bg)" fgColor="var(--error)" sparkline={[2, 1, 2, 1, 0, 1, openEscalations]} />
        <MetricCard label="Audit Logs" value={store.activityLogs.length} sub="Tracked actions" icon={Activity} bgColor="var(--info-bg)" fgColor="var(--info)" sparkline={[4, 8, 12, 15, 19, 22, store.activityLogs.length]} />
      </div>

      <div className="chart-card">
        <div className="card-header">
          <div className="card-title">Organization Call Trend vs Target</div>
          <SegmentedControl
            options={[{ value: 'current', label: 'This Week' }, { value: 'previous', label: 'Last Week' }]}
            value={compare}
            onChange={setCompare}
          />
        </div>
        <AreaLineChart series={trendSeries} target={store.config.dailyCallTarget} />
      </div>

      <div className="section-head"><div className="section-title">Quick Actions</div></div>
      <div className="metrics" style={{ marginBottom: 24 }}>
        {quickTiles.map(tile => (
          <Link key={tile.to} to={tile.to} className="metric" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="metric-icon" style={{ background: 'var(--surface-subtle)', color: tile.color }}>
              <tile.icon size={20} strokeWidth={1.6} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14.5 }}>{tile.label}</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{tile.desc}</div>
            </div>
          </Link>
        ))}
      </div>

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
                  <td>
                    <div className="cell-with-avatar">
                      <div className="avatar-sm" style={{ background: 'var(--primary)' }}>{l.actorName?.[0] || 'S'}</div>
                      <strong>{l.actorName}</strong>
                    </div>
                  </td>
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
