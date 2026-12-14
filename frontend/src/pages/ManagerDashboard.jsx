import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, BarChart3, CheckSquare, ArrowRight, Trophy, Clock, XCircle, Database, RefreshCw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import MetricCard from '../components/MetricCard'
import EmployeeCard from '../components/EmployeeCard'
import PerformanceChart from '../components/PerformanceChart'
import { WorkbookSummaryCard } from '../components/shared/WorkbookDataView'
import { formatDate, calcPercentage } from '../utils/helpers'

export default function ManagerDashboard() {
  const { user } = useAuth()
  const { getStore, getTeamSummary, getPendingApprovals, approveMiss, escalateEmployee, triggerAlert, syncWorkbookAll } = useData()
  const { addToast } = useToast()
  const [syncingWb, setSyncingWb] = useState(false)
  const [teamFilter, setTeamFilter] = useState('ALL')

  const store = getStore()
  const wbSnap = store.workbook?.snapshot
  const allSummary = getTeamSummary()
  const summary = teamFilter === 'ALL'
    ? allSummary
    : allSummary.filter(s => (s.teams || []).some(t => t.id === teamFilter))
  const approvals = getPendingApprovals()
  const leaderboard = [...summary].sort((a, b) => b.calls - a.calls)

  let teamCalls = 0, teamAnswered = 0, teamConverted = 0, teamSlots = 0, teamMissed = 0
  summary.forEach(s => {
    teamCalls += s.calls
    teamAnswered += s.answered
    teamConverted += s.converted
    teamSlots += s.done
    teamMissed += s.slotsMissed
  })

  async function handleEscalate(userId, name) {
    try {
      await escalateEmployee(userId, user.name, 'Flagged by Manager from Team Overview')
      addToast(`${name} escalated to Super Admin.`, 'warning')
    } catch (err) {
      addToast(err.message || `Failed to escalate ${name}.`, 'error')
    }
  }

  async function handleTrigger(userId, name) {
    try {
      await triggerAlert(userId, user.name)
      addToast(`Alert notification sent to ${name}.`, 'info')
    } catch (err) {
      addToast(err.message || `Failed to send alert to ${name}.`, 'error')
    }
  }

  async function handleApproval(a, approved) {
    await approveMiss(a.id, approved)
    addToast(`${approved ? 'Approved' : 'Rejected'} missed slot for ${a.empName}.`, approved ? 'success' : 'info')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title">Manager Team Overview</div>
          <div className="page-subtitle">{formatDate()} &middot; Daily Org Target: <strong className="tabular">{store.config.dailyCallTarget}</strong> calls</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)} aria-label="Filter by team" style={{ width: 'auto', minWidth: 160 }}>
            <option value="ALL">All Teams ({store.teams.length})</option>
            {store.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button
            className="btn btn-outline btn-sm"
            disabled={syncingWb}
            onClick={async () => {
              setSyncingWb(true)
              try {
                const r = await syncWorkbookAll()
                const c = r?.snapshot?.counts || {}
                addToast(`WorkBook synced: ${c.usersCount ?? 0} users, ${c.teamsCount ?? 0} teams, ${c.salepointTotalCalls ?? 0} calls.`, 'success')
              } catch (e) {
                addToast(e.message || 'WorkBook sync failed.', 'error')
              } finally {
                setSyncingWb(false)
              }
            }}
          >
            <RefreshCw size={14} /> {syncingWb ? 'Syncing...' : 'Sync WorkBook'}
          </button>
          <Link to="/manager/workbook" className="btn btn-outline btn-sm">
            <Database size={14} /> WorkBook Data
          </Link>
          <Link to="/manager/analytics" className="btn btn-outline btn-sm">
            Team Reports <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      <div className="metrics">
        <MetricCard label="Team Calls" value={teamCalls} sub={`${summary.length} active auditors`} icon={Users} bgColor="var(--primary-subtle)" fgColor="var(--primary)" />
        <MetricCard label="Answered" value={teamAnswered} sub={`${calcPercentage(teamAnswered, teamCalls)}% pick rate`} icon={CheckSquare} bgColor="var(--success-bg)" fgColor="var(--success)" />
        <MetricCard label="Converted" value={teamConverted} sub={`${calcPercentage(teamConverted, teamAnswered)}% conversion`} icon={BarChart3} bgColor="var(--purple-subtle)" fgColor="var(--purple)" />
        <MetricCard label="Slots Done" value={teamSlots} sub={`${teamMissed} missed today`} icon={CheckSquare} bgColor="var(--info-bg)" fgColor="var(--info)" />
      </div>

      <WorkbookSummaryCard targetTo="/manager/workbook" snapshot={wbSnap} />

      <div className="form-grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <div className="card-header">
            <div className="card-title"><Trophy size={17} color="var(--warning)" /> Team Leaderboard</div>
            <span className="badge badge-info">Today</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 340, overflowY: 'auto' }}>
            {leaderboard.map((emp, idx) => (
              <div key={emp.userId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'var(--surface-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="tabular" style={{ fontWeight: 800, fontSize: 13, color: 'var(--text-muted)', width: 18 }}>#{idx + 1}</span>
                  <div className="avatar-sm" style={{ background: emp.avatarColor }}>{emp.name[0]}</div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{emp.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{emp.done}/{emp.totalSlots} slots &middot; {calcPercentage(emp.converted, emp.answered)}% conv</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="tabular" style={{ fontWeight: 800, fontSize: 15 }}>{emp.calls} calls</div>
                  <div className="tabular" style={{ fontSize: 11.5, color: 'var(--success)', fontWeight: 600 }}>{emp.sales} sales pts</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title"><CheckSquare size={17} /> Pending Approvals ({approvals.length})</div>
            <Link to="/manager/approvals" className="btn btn-ghost btn-xs">View All</Link>
          </div>
          {approvals.length === 0 ? (
            <div className="empty-state" style={{ padding: 24 }}>No pending approvals. All caught up!</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 340, overflowY: 'auto' }}>
              {approvals.slice(0, 3).map((a, i) => (
                <div key={i} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <strong style={{ fontSize: 13.5 }}>{a.empName}</strong>
                      <span className="badge badge-warning"><Clock size={11} /> SLA Overdue</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{a.slotLabel}: &ldquo;{a.reason}&rdquo;</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-green btn-xs" onClick={() => handleApproval(a, true)}>Approve</button>
                    <button className="btn btn-red btn-xs" onClick={() => handleApproval(a, false)}><XCircle size={12} /> Reject</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <PerformanceChart summaries={summary} />

      <div className="section-head">
        <div className="section-title"><Users size={18} /> Team Cards</div>
      </div>
      <div className="team-cards">
        {summary.map(s => (
          <EmployeeCard
            key={s.userId}
            summary={s}
            onEscalate={() => handleEscalate(s.userId, s.name)}
            onTrigger={() => handleTrigger(s.userId, s.name)}
          />
        ))}
      </div>
    </div>
  )
}
