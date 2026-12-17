import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, BarChart3, CheckSquare, ArrowRight, Trophy, Clock, XCircle, Database, RefreshCw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import MetricCard from '../components/MetricCard'
import PerformanceChart from '../components/PerformanceChart'
import { WorkbookSummaryCard } from '../components/shared/WorkbookDataView'
import FilterSelect from '../components/FilterSelect'
import { formatDate, calcPercentage } from '../utils/helpers'

export default function ManagerDashboard() {
  const { user } = useAuth()
  const { getStore, getTeamSummary, getPendingApprovals, approveMiss, syncWorkbookAll } = useData()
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

  const teamRollups = store.teams.map(t => {
    const members = allSummary.filter(s => (s.teams || []).some(mt => mt.id === t.id))
    let calls = 0, answered = 0, converted = 0, done = 0, missed = 0
    members.forEach(m => {
      calls += m.calls
      answered += m.answered
      converted += m.converted
      done += m.done
      missed += m.slotsMissed
    })
    const totalSlots = members.length * (store.config.slots.length || 4)
    return {
      id: t.id,
      name: t.name,
      membersCount: members.length,
      calls,
      answered,
      converted,
      done,
      missed,
      totalSlots,
    }
  })

  async function handleApproval(a, approved) {
    try {
      await approveMiss(a.id, approved)
      const label = a.type === 'AUDIT_CORRECTION' ? 'correction request' : 'missed slot'
      addToast(`${approved ? 'Approved' : 'Rejected'} ${label} for ${a.empName}.`, approved ? 'success' : 'info')
    } catch (err) {
      addToast(err.message || 'Failed to submit decision.', 'error')
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title">Manager Team Overview</div>
          <div className="page-subtitle">{formatDate()} &middot; Daily Org Target: <strong className="tabular">{store.config.dailyCallTarget}</strong> calls</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <FilterSelect
            ariaLabel="Filter by team"
            value={teamFilter}
            onChange={setTeamFilter}
            options={[
              { value: 'ALL', label: `All Teams (${store.teams.length})` },
              ...store.teams.map(t => ({ value: t.id, label: t.name })),
            ]}
          />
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
                  addToast(`WorkBook synced: ${c.usersCount ?? 0} users, ${c.teamsCount ?? 0} teams, ${c.salepointTotalCalls ?? 0} calls.`, 'success')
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
        <div className="section-title"><Users size={18} /> Teams Overview ({teamRollups.length})</div>
        {teamFilter !== 'ALL' && (
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setTeamFilter('ALL')}>
            Show All Teams
          </button>
        )}
      </div>
      <div className="team-cards">
        {teamRollups.map(t => {
          const active = teamFilter === t.id
          const comp = calcPercentage(t.done, t.totalSlots)
          const barColor = comp >= 75 ? 'var(--green)' : comp >= 50 ? 'var(--amber)' : 'var(--red)'
          return (
            <div
              key={t.id}
              role="button"
              tabIndex={0}
              className="ecard"
              onClick={() => setTeamFilter(active ? 'ALL' : t.id)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTeamFilter(active ? 'ALL' : t.id) } }}
              style={{
                cursor: 'pointer',
                borderColor: active ? 'var(--primary)' : undefined,
                boxShadow: active ? '0 0 0 3px var(--primary-subtle)' : undefined,
              }}
            >
              <div className="ecard-top">
                <div className="ecard-user">
                  <div className="ecard-av" style={{ background: active ? 'var(--primary)' : '#4F46E5' }}>{t.name[0]}</div>
                  <div>
                    <div className="ecard-name">
                      {t.name}
                      {active && <span className="badge badge-primary" style={{ fontSize: 10.5, padding: '2px 7px' }}>Filtered</span>}
                    </div>
                    <div className="ecard-sub">{t.membersCount} member(s)</div>
                  </div>
                </div>
                <div className="ecard-stat">
                  <div className="big tabular">{t.calls}</div>
                  <div className="small">total calls</div>
                </div>
              </div>
              <div className="ecard-body">
                <div className="ecard-metrics">
                  <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--green)' }}>{t.answered}</div><div className="ml">Answered</div></div>
                  <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--primary)' }}>{t.converted}</div><div className="ml">Converted</div></div>
                  <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--red)' }}>{t.missed}</div><div className="ml">Missed</div></div>
                  <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--purple)' }}>{t.done}/{t.totalSlots}</div><div className="ml">Slots</div></div>
                </div>
                <div className="progress-info">
                  <span>Click card to filter dashboard</span>
                  <span className="tabular" style={{ fontWeight: 700 }}>{comp}% slots</span>
                </div>
                <div className="progress-track">
                  <div className="progress-bar" style={{ width: `${comp}%`, background: barColor }} />
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
