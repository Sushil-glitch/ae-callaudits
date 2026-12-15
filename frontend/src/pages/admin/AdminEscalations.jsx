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
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [busyId, setBusyId] = useState(null)

  const counts = {
    ALL: store.escalations.length,
    Open: store.escalations.filter(e => e.status === 'Open').length,
    Resolved: store.escalations.filter(e => e.status === 'Resolved').length,
    Declined: store.escalations.filter(e => e.status === 'Declined').length,
  }
  const filteredEscalations = statusFilter === 'ALL'
    ? store.escalations
    : store.escalations.filter(e => e.status === statusFilter)

  async function handleResolve(escId, action = 'accept') {
    if (busyId === escId) return
    const isDecline = action === 'decline'
    const note = (notes[escId] || '').trim() || (isDecline ? 'Declined by Super Admin.' : 'Reviewed and accepted. Escalation notice sent to employee.')
    setBusyId(escId)
    try {
      const res = await resolveEscalation(escId, note, user.name, action)
      if (isDecline) {
        addToast('Escalation declined. Manager notified in-app (no email sent to employee).', 'info')
      } else if (res?.mailResult?.mode === 'smtp' && res?.mailResult?.sent) {
        addToast('Escalation accepted and email sent to employee via manager.', 'success')
      } else {
        addToast(`Escalation accepted, but SMTP email failed (${res?.mailResult?.smtpError || res?.mailResult?.reason || 'fallback'}). Check Render SMTP env vars.`, 'warning')
      }
    } catch (err) {
      addToast(err.message || 'Failed to update escalation.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><AlertTriangle size={24} /> Escalation Resolution Center</div>
          <div className="page-subtitle">Review and resolve manager-escalated performance alerts</div>
        </div>
      </div>

      <div className="tabs-line" role="tablist">
        {[
          { key: 'ALL', label: `All (${counts.ALL})` },
          { key: 'Open', label: `Pending Approval (${counts.Open})` },
          { key: 'Resolved', label: `Accepted & Sent (${counts.Resolved})` },
          { key: 'Declined', label: `Declined (${counts.Declined})` },
        ].map(t => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={statusFilter === t.key}
            className={`tab-line-btn ${statusFilter === t.key ? 'active' : ''}`}
            onClick={() => setStatusFilter(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filteredEscalations.length === 0 ? (
        <div className="empty-state big">
          <CheckCircle size={40} />
          <h3>No Escalations</h3>
          <p>{statusFilter === 'ALL' ? 'All teams are operating normally.' : 'No escalations match this status.'}</p>
        </div>
      ) : (
        <div className="escalation-list">
          {filteredEscalations.map(esc => {
            const empName = esc.employeeName || esc.user?.name || 'Employee'
            const byName = esc.escalatedByName || (typeof esc.escalatedBy === 'string' ? esc.escalatedBy : esc.escalatedBy?.name) || 'Manager'
            return (
            <div key={esc.id} className={`escalation-card ${esc.status === 'Resolved' ? 'resolved' : ''}`}>
              <div className="escalation-header">
                <div className="escalation-left">
                  <div className="avatar" style={{ background: esc.status === 'Resolved' ? 'var(--green)' : 'var(--red)' }}>
                    {empName[0]}
                  </div>
                  <div>
                    <div className="escalation-name">{empName}</div>
                    <div className="escalation-time"><Clock size={13} /> {esc.date} at {esc.time} &middot; Escalated by {byName}</div>
                  </div>
                </div>
                <span className={`badge ${esc.status === 'Resolved' ? 'badge-done' : esc.status === 'Declined' ? 'badge-warning' : 'badge-missed'}`}>
                  {esc.status === 'Resolved' ? 'Accepted & Sent' : esc.status === 'Declined' ? 'Declined' : 'Pending Approval'}
                </span>
              </div>

              <div className="escalation-body">
                <div className="escalation-stat"><span className="label">Slots Completed</span><span className="value">{esc.slotsCompleted}/{store.config.slots.length || 4}</span></div>
                <div className="escalation-stat"><span className="label">Total Calls</span><span className="value">{esc.totalCalls}</span></div>
                <div className="escalation-stat"><span className="label">Slots Missed</span><span className="value">{esc.slotsMissed}</span></div>
                <div className="escalation-stat"><span className="label">Follow-ups Pending</span><span className="value">{esc.pendingFollowups}</span></div>
              </div>

              <div className="escalation-note">
                <div><strong>Reason:</strong> {esc.reason}</div>
                {esc.status === 'Open' ? (
                  <div style={{ display: 'flex', gap: 8, flex: '1 1 280px', maxWidth: 520, flexWrap: 'wrap' }}>
                    <input
                      placeholder="Approval / decline note..."
                      value={notes[esc.id] || ''}
                      onChange={e => setNotes(p => ({ ...p, [esc.id]: e.target.value }))}
                      style={{ flex: 1, minWidth: 160 }}
                    />
                    <button type="button" className="btn btn-green btn-sm" disabled={busyId === esc.id} onClick={() => handleResolve(esc.id, 'accept')}>
                      {busyId === esc.id ? 'Processing...' : 'Accept & Send Mail'}
                    </button>
                    <button type="button" className="btn btn-red btn-sm" disabled={busyId === esc.id} onClick={() => handleResolve(esc.id, 'decline')}>
                      Decline
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div><strong>{esc.status === 'Declined' ? 'Declined' : 'Accepted'}{esc.resolvedBy ? ` by ${esc.resolvedBy}` : ''}:</strong> {esc.resolutionNote}</div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: esc.status === 'Declined' ? 'var(--amber)' : 'var(--green)' }}>
                      {esc.status === 'Declined' ? 'Escalation declined — no email sent to employee.' : 'Email sent to employee via manager.'}
                    </div>
                  </div>
                )}
              </div>
            </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
