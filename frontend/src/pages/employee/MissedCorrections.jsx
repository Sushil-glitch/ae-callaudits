import { useState } from 'react'
import { AlertTriangle, Send } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { getDateOffset } from '../../services/mockStore'

export default function MissedCorrections() {
  const { user } = useAuth()
  const { getStore, submitCorrection } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const [date, setDate] = useState(getDateOffset(0))
  const [slotId, setSlotId] = useState(store.config.slots[0]?.id || 's1')
  const [proposedCalls, setProposedCalls] = useState('')
  const [reason, setReason] = useState('')

  const missedSlots = []
  Object.values(store.audits)
    .filter(a => a.userId === user.id)
    .forEach(rec => {
      store.config.slots.forEach(s => {
        const sd = rec.slots[s.id]
        if (sd?.status === 'missed') {
          missedSlots.push({ date: rec.date, slotLabel: s.label, ...sd })
        }
      })
    })

  const myCorrections = store.correctionRequests.filter(c => c.userId === user.id)

  async function handleRequestCorrection(e) {
    e.preventDefault()
    if (!proposedCalls || !reason.trim()) {
      addToast('Please enter proposed total calls and a reason.', 'warning')
      return
    }
    try {
      await submitCorrection(user.id, date, slotId, reason.trim(), proposedCalls)
      setProposedCalls('')
      setReason('')
      addToast('Correction request submitted to your manager.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to submit correction request.', 'error')
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><AlertTriangle size={24} /> Missed Slots &amp; Corrections</div>
          <div className="page-subtitle">Track missed audit approvals and submit data correction requests</div>
        </div>
      </div>

      <div className="form-grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <div className="card-header"><div className="card-title">Request Audit Correction</div></div>
          <form onSubmit={handleRequestCorrection}>
            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label">Audit Date</label>
                <input type="date" value={date} onChange={e => setDate(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">Time Slot</label>
                <select value={slotId} onChange={e => setSlotId(e.target.value)}>
                  {store.config.slots.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </div>
            </div>
            <div className="field-group">
              <label className="field-label">Corrected Total Calls</label>
              <input type="number" min="1" placeholder="e.g. 42" value={proposedCalls} onChange={e => setProposedCalls(e.target.value)} />
            </div>
            <div className="field-group">
              <label className="field-label">Reason for Correction</label>
              <textarea placeholder="Explain why the submitted count needs adjustment..." value={reason} onChange={e => setReason(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary"><Send size={14} /> Submit Request</button>
          </form>
        </div>

        <div className="card">
          <div className="card-header"><div className="card-title">Missed Slot Reasons ({missedSlots.length})</div></div>
          {missedSlots.length === 0 ? (
            <div className="empty-state">No missed slots recorded. Great job!</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {missedSlots.map((m, i) => (
                <div key={i} className={`miss-box ${m.missApproved === null ? 'waiting' : m.missApproved ? 'ok' : 'no'}`}>
                  <div>
                    <strong>{m.date} &middot; {m.slotLabel}</strong> —{' '}
                    {m.missApproved === null ? 'Awaiting Approval' : m.missApproved ? 'Approved' : 'Rejected'}
                    <div style={{ marginTop: 2 }}>{m.missReason}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="section-head"><div className="section-title">My Correction Requests</div></div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr><th>Date</th><th>Slot</th><th>Proposed Calls</th><th>Reason</th><th>Status</th><th>Reviewed By</th></tr>
          </thead>
          <tbody>
            {myCorrections.length === 0 ? (
              <tr><td colSpan="6" className="tbl-empty">No correction requests submitted yet.</td></tr>
            ) : myCorrections.map(c => {
              const statusText = c.statusLabel || (c.status === 'APPROVED' ? 'Approved' : c.status === 'REJECTED' ? 'Rejected' : c.status === 'PENDING' ? 'Pending' : c.status)
              return (
              <tr key={c.id}>
                <td>{c.date}</td>
                <td>{c.slotLabel || (c.slotId ? String(c.slotId).toUpperCase() : '—')}</td>
                <td style={{ fontWeight: 700 }}>{c.proposedCalls}</td>
                <td>{c.reason}</td>
                <td><span className={`badge ${statusText === 'Approved' ? 'badge-done' : statusText === 'Rejected' ? 'badge-missed' : 'badge-warning'}`}>{statusText}</span></td>
                <td>{c.reviewedBy || '—'}</td>
              </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
