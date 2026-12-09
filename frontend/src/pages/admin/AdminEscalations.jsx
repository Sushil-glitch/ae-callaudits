import { useState } from 'react'
import { AlertTriangle, Clock, CheckCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'

export default function AdminEscalations() {
  const { user } = useAuth()
  const { getStore, resolveEscalation } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const [notes, setNotes] = useState({})

  function handleResolve(escId) {
    const note = (notes[escId] || '').trim() || 'Reviewed and coaching scheduled.'
    resolveEscalation(escId, note, user.name)
    addToast('Escalation marked as resolved.', 'success')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><AlertTriangle size={24} /> Escalation Resolution Center</div>
          <div className="page-subtitle">Review and resolve manager-escalated performance alerts</div>
        </div>
      </div>

      {store.escalations.length === 0 ? (
        <div className="empty-state big">
          <CheckCircle size={40} />
          <h3>No Escalations</h3>
          <p>All teams are operating normally.</p>
        </div>
      ) : (
        <div className="escalation-list">
          {store.escalations.map(esc => (
            <div key={esc.id} className={`escalation-card ${esc.status === 'Resolved' ? 'resolved' : ''}`}>
              <div className="escalation-header">
                <div className="escalation-left">
                  <div className="avatar" style={{ background: esc.status === 'Resolved' ? 'var(--green)' : 'var(--red)' }}>
                    {esc.employeeName[0]}
                  </div>
                  <div>
                    <div className="escalation-name">{esc.employeeName}</div>
                    <div className="escalation-time"><Clock size={13} /> {esc.date} at {esc.time} &middot; Escalated by {esc.escalatedBy}</div>
                  </div>
                </div>
                <span className={`badge ${esc.status === 'Resolved' ? 'badge-done' : 'badge-missed'}`}>{esc.status}</span>
              </div>

              <div className="escalation-body">
                <div className="escalation-stat"><span className="label">Slots Completed</span><span className="value">{esc.slotsCompleted}/4</span></div>
                <div className="escalation-stat"><span className="label">Total Calls</span><span className="value">{esc.totalCalls}</span></div>
                <div className="escalation-stat"><span className="label">Slots Missed</span><span className="value">{esc.slotsMissed}</span></div>
                <div className="escalation-stat"><span className="label">Follow-ups Pending</span><span className="value">{esc.pendingFollowups}</span></div>
              </div>

              <div className="escalation-note">
                <div><strong>Reason:</strong> {esc.reason}</div>
                {esc.status === 'Open' ? (
                  <div style={{ display: 'flex', gap: 8, flex: '1 1 260px', maxWidth: 460 }}>
                    <input
                      placeholder="Resolution note..."
                      value={notes[esc.id] || ''}
                      onChange={e => setNotes(p => ({ ...p, [esc.id]: e.target.value }))}
                    />
                    <button className="btn btn-green btn-sm" onClick={() => handleResolve(esc.id)}>Resolve</button>
                  </div>
                ) : (
                  <div><strong>Resolved by {esc.resolvedBy}:</strong> {esc.resolutionNote}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
