import { useState, useEffect } from 'react'
import { Clock, Send, AlertTriangle, CheckCircle, XCircle, Database } from 'lucide-react'

export default function SlotCard({ slot, slotData, onSubmit, onMiss, isNextUp = false, userId = '', date = '', wbDefaults = null }) {
  const draftKey = `af_draft_${userId || 'anon'}_${date || 'today'}_${slot.id}`
  const [form, setForm] = useState(() => {
    try {
      const saved = localStorage.getItem(draftKey)
      if (saved) return JSON.parse(saved)
    } catch {
      // ignore
    }
    return { totalCalls: '', answered: '', converted: '', unanswered: '', ignored: '', salesPoints: '' }
  })
  const [draftSaved, setDraftSaved] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const isPending = slotData.status === 'pending'
  const isDone = slotData.status === 'submitted'
  const isMiss = slotData.status === 'missed'

  useEffect(() => {
    if (!isPending) return
    const hasVal = Object.values(form).some(v => v !== '')
    if (!hasVal) return
    try {
      localStorage.setItem(draftKey, JSON.stringify(form))
      setDraftSaved(true)
    } catch {
      // ignore
    }
  }, [form, isPending, draftKey])

  const totalNum = Number(form.totalCalls || 0)
  const ansNum = Number(form.answered || 0)
  const convNum = Number(form.converted || 0)
  const ansInvalid = totalNum > 0 && ansNum > totalNum
  const convInvalid = ansNum > 0 && convNum > ansNum

  function handleChange(field, val) {
    setForm(prev => ({ ...prev, [field]: val }))
  }

  async function handleSubmit() {
    if (ansInvalid || convInvalid || submitting) return
    setSubmitting(true)
    try {
      const ok = await onSubmit(slot.id, form)
      if (ok !== false) {
        try { localStorage.removeItem(draftKey) } catch { /* ignore */ }
        setDraftSaved(false)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={`slot ${isNextUp && isPending ? 'next-up' : ''}`}>
      <div className="slot-head">
        <span className="slot-time">
          <Clock size={16} style={{ color: 'var(--text-muted)' }} />
          <span>{slot.label}</span>
          {slot.deadline && <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 500 }}>by {slot.deadline}</span>}
        </span>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {isNextUp && isPending && <span className="badge badge-primary">Next Up</span>}
          {isPending && <span className="badge badge-pending">Pending</span>}
          {isDone && <span className="badge badge-done">Submitted</span>}
          {isMiss && <span className="badge badge-missed">Missed</span>}
        </div>
      </div>

      <div className="slot-body">
        {isPending && (
          <>
            <div className="slot-form">
              {[
                { key: 'totalCalls', label: 'Total Calls' },
                { key: 'answered', label: 'Answered' },
                { key: 'converted', label: 'Converted' },
                { key: 'unanswered', label: 'Unanswered' },
                { key: 'ignored', label: 'Ignored' },
                { key: 'salesPoints', label: 'Sales Points' }
              ].map(f => (
                <div className="field-group" key={f.key}>
                  <span className="field-label">{f.label}</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={form[f.key]}
                    onChange={e => handleChange(f.key, e.target.value)}
                  />
                </div>
              ))}
            </div>

            {(ansInvalid || convInvalid) && (
              <div className="field-error" style={{ marginTop: 10 }}>
                {ansInvalid ? 'Answered calls cannot exceed Total Calls.' : 'Converted cannot exceed Answered calls.'}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, fontSize: 11.5, color: 'var(--text-muted)' }}>
              <span>Live sum: <strong className="tabular">{totalNum}</strong> calls</span>
              {draftSaved && <span style={{ color: 'var(--success)', fontWeight: 600 }}>Draft autosaved</span>}
            </div>
          </>
        )}

        {isDone && (
          <div style={{ animation: 'popIn 0.25s ease-out' }}>
            <div className="slot-data">
              <div className="slot-datum">
                <div className="datum-val" style={{ color: 'var(--text)' }}>{slotData.data.totalCalls || 0}</div>
                <div className="datum-label">Calls</div>
              </div>
              <div className="slot-datum">
                <div className="datum-val" style={{ color: 'var(--success)' }}>{slotData.data.answered || 0}</div>
                <div className="datum-label">Answered</div>
              </div>
              <div className="slot-datum">
                <div className="datum-val" style={{ color: 'var(--primary)' }}>{slotData.data.converted || 0}</div>
                <div className="datum-label">Converted</div>
              </div>
              <div className="slot-datum">
                <div className="datum-val" style={{ color: 'var(--error)' }}>{slotData.data.unanswered || 0}</div>
                <div className="datum-label">Unanswered</div>
              </div>
              <div className="slot-datum">
                <div className="datum-val" style={{ color: 'var(--warning)' }}>{slotData.data.ignored || 0}</div>
                <div className="datum-label">Ignored</div>
              </div>
              <div className="slot-datum">
                <div className="datum-val" style={{ color: 'var(--purple)' }}>{slotData.data.salesPoints || 0}</div>
                <div className="datum-label">Sales Pts</div>
              </div>
            </div>
          </div>
        )}

        {isMiss && (
          <div className={`miss-box ${slotData.missApproved === null ? 'waiting' : slotData.missApproved ? 'ok' : 'no'}`}>
            {slotData.missApproved === null ? <Clock size={16} /> : slotData.missApproved ? <CheckCircle size={16} /> : <XCircle size={16} />}
            <div>
              <strong>{slotData.missApproved === null ? 'Awaiting Approval' : slotData.missApproved ? 'Approved' : 'Rejected'}</strong>
              <br />{slotData.missReason}
            </div>
          </div>
        )}
      </div>

      {isPending && (
        <div className="slot-foot">
          <button className="btn btn-primary btn-sm" onClick={handleSubmit} disabled={ansInvalid || convInvalid || submitting}>
            <Send size={14} /> {submitting ? 'Submitting...' : 'Submit Audit'}
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => onMiss(slot.id)}>
            <AlertTriangle size={14} /> Mark Missed
          </button>
          {wbDefaults && Number(wbDefaults.totalCalls) > 0 && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ marginLeft: 'auto', color: 'var(--primary)' }}
              onClick={() => setForm(prev => ({
                ...prev,
                totalCalls: String(wbDefaults.totalCalls ?? 0),
                answered: String(wbDefaults.answered ?? 0),
                converted: String(wbDefaults.converted ?? 0),
                unanswered: String(wbDefaults.unanswered ?? 0),
              }))}
            >
              <Database size={13} /> Fill from WorkBook
            </button>
          )}
        </div>
      )}
    </div>
  )
}
