import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Shield, Users, Phone, AlertTriangle, Activity, ArrowRight, Sliders, FileText, Cpu, RefreshCw, Database } from 'lucide-react'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import MetricCard from '../components/MetricCard'
import { AreaLineChart, SegmentedControl } from '../components/charts/Charts'
import { WorkbookSummaryCard } from '../components/shared/WorkbookDataView'
import { formatDate } from '../utils/helpers'

export default function SuperAdminDashboard() {
  const { getStore, getTeamSummary, syncWorkbookAll } = useData()
  const { addToast } = useToast()
  const [compare, setCompare] = useState('combined')
  const [syncingWb, setSyncingWb] = useState(false)
  const store = getStore()
  const summary = getTeamSummary()

  const totalCalls = summary.reduce((s, e) => s + e.calls, 0)
  const openEscalations = store.escalations.filter(e => e.status === 'Open').length

  const trendSeries = store.config.slots.map((s, idx) => {
    let val = 0
    summary.forEach(emp => {
      const slotVal = Number(emp.data?.slots?.[s.id]?.data?.totalCalls || 0)
      if (slotVal > 0) {
        val += slotVal
      } else if (compare === 'combined' && emp.fromSalepoint && emp.salepoint) {
        const spIntervals = [
          emp.salepoint.interval1100,
          emp.salepoint.interval1240,
          emp.salepoint.interval1640,
          emp.salepoint.interval1900,
        ]
        val += Number(spIntervals[idx] || 0)
      }
    })
    return { label: s.label, value: val }
  })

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
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn btn-outline btn-sm"
            disabled={syncingWb}
            onClick={async () => {
              setSyncingWb(true)
              try {
                const r = await syncWorkbookAll()
                if (r?.success === false) {
                  addToast(`WorkBook server busy (${r.warning || 'unavailable'}) — showing latest cached data.`, 'warning')
                } else {
                  const c = r?.snapshot?.counts || {}
                  addToast(`WorkBook synced: ${c.usersCount ?? 0} users, ${c.teamsCount ?? 0} teams, ${c.tasksCount ?? 0} tasks.`, 'success')
                }
              } catch (e) {
                addToast(e.message || 'WorkBook sync failed.', 'error')
              } finally {
                setSyncingWb(false)
              }
            }}
          >
            <RefreshCw size={14} /> {syncingWb ? 'Syncing...' : 'Sync WorkBook'}
          </button>
          <Link to="/admin/workbook" className="btn btn-outline btn-sm"><Database size={14} /> WorkBook Data</Link>
          <Link to="/admin/users" className="btn btn-outline btn-sm">Manage Users</Link>
          <Link to="/admin/reports" className="btn btn-primary btn-sm">Reports &amp; CSV <ArrowRight size={14} /></Link>
        </div>
      </div>

      <div className="metrics">
        <MetricCard label="Active Users" value={store.users.filter(u => u.status === 'active').length} sub={`${store.teams.length} teams`} icon={Users} bgColor="var(--primary-subtle)" fgColor="var(--primary)" />
        <MetricCard label="Company Calls" value={totalCalls} sub={`Target: ${store.config.dailyCallTarget}`} icon={Phone} bgColor="var(--success-bg)" fgColor="var(--success)" />
        <MetricCard label="Open Escalations" value={openEscalations} sub={`${store.escalations.length} total`} icon={AlertTriangle} bgColor="var(--error-bg)" fgColor="var(--error)" />
        <MetricCard label="Audit Logs" value={store.activityLogs.length} sub="Tracked actions" icon={Activity} bgColor="var(--info-bg)" fgColor="var(--info)" />
      </div>

      <WorkbookSummaryCard targetTo="/admin/workbook" snapshot={store.workbook?.snapshot} />

      <div className="chart-card">
        <div className="card-header">
          <div className="card-title">Organization Call Trend vs Target</div>
          <SegmentedControl
            options={[{ value: 'combined', label: 'All Calls (Sync + Slots)' }, { value: 'slots', label: 'Audit Slots Only' }]}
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
              {store.activityLogs.length === 0 ? (
                <tr><td colSpan="4" className="tbl-empty">No activity recorded yet.</td></tr>
              ) : store.activityLogs.slice(0, 6).map(l => (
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
