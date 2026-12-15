import { useState } from 'react'
import { CheckSquare, XCircle } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import FilterSelect from '../../components/FilterSelect'

export default function ManagerApprovals() {
  const { getStore, getPendingApprovals, approveMiss } = useData()
  const { addToast } = useToast()
  const store = getStore()
  const [teamFilter, setTeamFilter] = useState('ALL')
  const [notes, setNotes] = useState({})

  const allApprovals = getPendingApprovals()
  const approvals = teamFilter === 'ALL'
    ? allApprovals
    : allApprovals.filter(a => {
        const emp = store.users.find(u => u.id === a.userId)
        return (emp?.teams || []).some(t => t.id === teamFilter)
      })

  async function handleDecision(a, approved) {
    try {
      await approveMiss(a.id, approved, notes[a.id] || '')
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
          <div className="page-title"><CheckSquare size={24} /> Missed Audit Approvals</div>
          <div className="page-subtitle">Review and approve or reject employee missed-slot explanations</div>
        </div>
        <FilterSelect
          ariaLabel="Filter approvals by team"
          value={teamFilter}
          onChange={setTeamFilter}
          options={[
            { value: 'ALL', label: `All Teams (${store.teams.length})` },
            ...store.teams.map(t => ({ value: t.id, label: t.name })),
          ]}
        />
      </div>

      {approvals.length === 0 ? (
        <div className="empty-state big">
          <CheckSquare size={40} />
          <h3>All Caught Up</h3>
          <p>No pending missed audit requests right now.</p>
        </div>
      ) : (
        <div className="approvals-list">
          {approvals.map((a, i) => (
            <div key={a.id || `${a.userId}_${a.slotId}_${i}`} className="approval-card">
              <div style={{ flex: 1, minWidth: 220 }}>
                <div className="approval-top">
                  <div className="avatar-sm" style={{ background: a.avatarColor || '#2563EB' }}>{a.empName[0]}</div>
                  <span className="approval-name">{a.empName}</span>
                  <span className="approval-slot">{a.date} &middot; {a.slotLabel}</span>
                  <span className={`badge ${a.type === 'AUDIT_CORRECTION' ? 'badge-primary' : 'badge-warning'}`}>
                    {a.type === 'AUDIT_CORRECTION' ? `Correction (${a.proposedCalls ?? 0} calls)` : 'Missed Slot'}
                  </span>
                </div>
                <div className="approval-reason">&ldquo;{a.reason}&rdquo;</div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  placeholder="Optional note..."
                  value={notes[a.id] || ''}
                  onChange={e => setNotes(p => ({ ...p, [a.id]: e.target.value }))}
                  style={{ width: 170, fontSize: 12.5 }}
                />
                <button className="btn btn-green btn-sm" onClick={() => handleDecision(a, true)}>
                  <CheckSquare size={14} /> Approve
                </button>
                <button className="btn btn-red btn-sm" onClick={() => handleDecision(a, false)}>
                  <XCircle size={14} /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
