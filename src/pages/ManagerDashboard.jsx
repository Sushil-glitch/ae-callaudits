import { Link } from 'react-router-dom'
import { Users, BarChart3, CheckSquare, ArrowRight } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import MetricCard from '../components/MetricCard'
import EmployeeCard from '../components/EmployeeCard'
import PerformanceChart from '../components/PerformanceChart'
import { formatDate } from '../utils/helpers'

export default function ManagerDashboard() {
  const { user } = useAuth()
  const { getStore, getTeamSummary, getPendingApprovals, escalateEmployee, triggerAlert } = useData()
  const { addToast } = useToast()

  const store = getStore()
  const summary = getTeamSummary()
  const approvals = getPendingApprovals()

  let teamCalls = 0, teamAnswered = 0, teamConverted = 0, teamSlots = 0, teamMissed = 0
  summary.forEach(s => {
    teamCalls += s.calls
    teamAnswered += s.answered
    teamConverted += s.converted
    teamSlots += s.done
    teamMissed += s.slotsMissed
  })

  function handleEscalate(userId, name) {
    escalateEmployee(userId, user.name, 'Flagged by Manager from Team Overview')
    addToast(`${name} escalated to Super Admin.`, 'warning')
  }

  function handleTrigger(userId, name) {
    triggerAlert(userId, user.name)
    addToast(`Alert notification sent to ${name}.`, 'info')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title">Manager Team Overview</div>
          <div className="page-subtitle">{formatDate()} &middot; Daily Org Target: {store.config.dailyCallTarget} calls</div>
        </div>
        {approvals.length > 0 && (
          <Link to="/manager/approvals" className="btn btn-warning btn-sm">
            <CheckSquare size={15} /> {approvals.length} Pending Approvals <ArrowRight size={14} />
          </Link>
        )}
      </div>

      <div className="metrics">
        <MetricCard label="Team Calls" value={teamCalls} sub={`${summary.length} active auditors`} icon={Users} bgColor="var(--primary-subtle)" fgColor="var(--primary)" />
        <MetricCard label="Answered" value={teamAnswered} sub={`${teamCalls ? Math.round((teamAnswered / teamCalls) * 100) : 0}% pick rate`} icon={CheckSquare} bgColor="var(--green-subtle)" fgColor="var(--green)" />
        <MetricCard label="Converted" value={teamConverted} sub={`${teamAnswered ? Math.round((teamConverted / teamAnswered) * 100) : 0}% conversion`} icon={BarChart3} bgColor="var(--purple-subtle)" fgColor="var(--purple)" />
        <MetricCard label="Slots Done" value={teamSlots} sub={`${teamMissed} missed today`} icon={CheckSquare} bgColor="var(--green-subtle)" fgColor="var(--green)" />
      </div>

      <div className="section-head">
        <div className="section-title"><BarChart3 size={19} /> Performance Comparison</div>
      </div>
      <PerformanceChart summaries={summary} />

      <div className="section-head">
        <div className="section-title"><Users size={19} /> Team Cards</div>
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
