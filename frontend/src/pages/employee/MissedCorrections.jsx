import { useState, useEffect } from 'react'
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
  const [proposedAnswered, setProposedAnswered] = useState('')
  const [proposedConverted, setProposedConverted] = useState('')
  const [proposedSalesPts, setProposedSalesPts] = useState('')
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const selectedSlot = store.audits?.[`${user.id}_${date}`]?.slots?.[slotId]
  const hasSubmittedAudit = Boolean(selectedSlot?.submissionId && selectedSlot?.status === 'submitted')
  const isMissedSlot = selectedSlot?.status === 'missed'

  useEffect(() => {
    if (hasSubmittedAudit && selectedSlot?.data) {
      setProposedCalls(String(selectedSlot.data.totalCalls ?? ''))
      setProposedAnswered(String(selectedSlot.data.answered ?? 0))
      setProposedConverted(String(selectedSlot.data.converted ?? 0))
      setProposedSalesPts(String(selectedSlot.data.salesPoints ?? 0))
    } else {
      setProposedCalls('')
      setProposedAnswered('')
      setProposedConverted('')
      setProposedSalesPts('')
    }
  }, [date, slotId, hasSubmittedAudit, selectedSlot?.data])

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
    if (!hasSubmittedAudit) {
      addToast('Select a date and slot that already has a submitted audit.', 'warning')
      return
    }
    const callsNum = Number(proposedCalls)
    const ansNum = Number(proposedAnswered || 0)
    const convNum = Number(proposedConverted || 0)
    if (!callsNum || callsNum < 1 || !reason.trim()) {
      addToast('Please enter proposed total calls and a reason.', 'warning')
      return
    }
    if (ansNum > callsNum) {
      addToast('Corrected Answered calls cannot exceed Total Calls.', 'warning')
      return
    }
    if (convNum > ansNum) {
      addToast('Corrected Converted calls cannot exceed Answered calls.', 'warning')
      return
    }
    setSubmitting(true)
    try {
      await submitCorrection(user.id, date, slotId, reason.trim(), callsNum, {
        answered: ansNum,
        converted: convNum,
        salesPoints: Number(proposedSalesPts || 0),
      })
      setReason('')
      addToast('Correction request submitted to your manager.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to submit correction request.', 'error')
    } finally {
      setSubmitting(false)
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
            <div style={{ fontSize: 12, marginBottom: 12, color: hasSubmittedAudit ? 'var(--text-secondary)' : 'var(--amber)' }}>
              {hasSubmittedAudit
                ? `Current submitted values: ${selectedSlot.data?.totalCalls || 0} calls, ${selectedSlot.data?.answered || 0} answered, ${selectedSlot.data?.converted || 0} converted, ${selectedSlot.data?.salesPoints || 0} pts`
                : isMissedSlot
                  ? 'This slot is marked Missed — corrections only apply to submitted audits.'
                  : 'No submitted audit found for this date and slot.'}
            </div>
            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label">Corrected Total Calls</label>
                <input type="number" min="1" placeholder="e.g. 42" value={proposedCalls} onChange={e => setProposedCalls(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">Corrected Answered</label>
                <input type="number" min="0" placeholder="0" value={proposedAnswered} onChange={e => setProposedAnswered(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">Corrected Converted</label>
                <input type="number" min="0" placeholder="0" value={proposedConverted} onChange={e => setProposedConverted(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">Corrected Sales Points</label>
                <input type="number" min="0" placeholder="0" value={proposedSalesPts} onChange={e => setProposedSalesPts(e.target.value)} />
              </div>
            </div>
            <div className="field-group">
              <label className="field-label">Reason for Correction</label>
              <textarea placeholder="Explain why the submitted count needs adjustment..." value={reason} onChange={e => setReason(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={!hasSubmittedAudit || submitting}><Send size={14} /> {submitting ? 'Submitting...' : 'Submit Request'}</button>
          </form>
        </div>

        <div className="card">
          <div className="card-header"><div className="card-title">Missed Slot Reasons ({missedSlots.length})</div></div>
          {missedSlots.length === 0 ? (
            <div className="empty-state">No missed slots recorded. Great job!</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 460, overflowY: 'auto', paddingRight: 4 }}>
              {missedSlots.map((m, i) => {
                const isAuto = m.missApproved === null && m.missReason === 'Auto-detected missed deadline'
                const statusLabel = m.missApproved === true ? 'Approved' : m.missApproved === false ? 'Rejected' : isAuto ? 'Auto-detected' : 'Awaiting Approval'
                return (
                <div key={i} className={`miss-box ${m.missApproved === null ? 'waiting' : m.missApproved ? 'ok' : 'no'}`}>
                  <div>
                    <strong>{m.date} &middot; {m.slotLabel}</strong> — {statusLabel}
                    <div style={{ marginTop: 2 }}>{m.missReason}</div>
                    {m.reviewNote && <div style={{ marginTop: 4, fontSize: 12, color: 'var(--text-secondary)' }}>Manager note: {m.reviewNote}</div>}
                  </div>
                </div>
                )
              })}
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
