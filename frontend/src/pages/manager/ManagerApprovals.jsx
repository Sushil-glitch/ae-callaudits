import { CheckSquare, XCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'

export default function ManagerApprovals() {
  const { user } = useAuth()
  const { getPendingApprovals, approveMiss } = useData()
  const { addToast } = useToast()

  const approvals = getPendingApprovals()

  async function handleDecision(a, approved) {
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
          <div className="page-title"><CheckSquare size={24} /> Missed Audit Approvals</div>
          <div className="page-subtitle">Review and approve or reject employee missed-slot explanations</div>
        </div>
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
            <div key={`${a.userId}_${a.slotId}_${i}`} className="approval-card">
              <div>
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
              <div style={{ display: 'flex', gap: 8 }}>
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
