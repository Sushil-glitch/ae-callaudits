import { useState } from 'react'
import { Clock, Send, AlertTriangle, CheckCircle, XCircle, Hourglass } from 'lucide-react'
import ENV from '../config/env'

export default function SlotCard({ slot, slotData, onSubmit, onMiss }) {
  const [form, setForm] = useState({
    totalCalls: '', answered: '', converted: '',
    unanswered: '', ignored: '', salesPoints: ''
  })

  const isPending = slotData.status === 'pending'
  const isDone = slotData.status === 'submitted'
  const isMiss = slotData.status === 'missed'

  function handleChange(field, val) {
    setForm(prev => ({ ...prev, [field]: val }))
  }

  function handleSubmit() {
    onSubmit(slot.id, form)
  }

  return (
    <div className="slot">
      <div className="slot-head">
        <span className="slot-time">
          <Clock size={16} style={{ color: 'var(--ink-muted)' }} />
          {slot.label}
        </span>
        {isPending && <span className="badge badge-pending">Pending</span>}
        {isDone && <span className="badge badge-done">Submitted</span>}
        {isMiss && <span className="badge badge-missed">Missed</span>}
      </div>

      <div className="slot-body">
        {isPending && (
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
        )}

        {isDone && (
          <div className="slot-data">
            <div className="slot-datum">
              <div className="datum-val" style={{ color: 'var(--ink)' }}>{slotData.data.totalCalls || 0}</div>
              <div className="datum-label">Calls</div>
            </div>
            <div className="slot-datum">
              <div className="datum-val" style={{ color: 'var(--green)' }}>{slotData.data.answered || 0}</div>
              <div className="datum-label">Answered</div>
            </div>
            <div className="slot-datum">
              <div className="datum-val" style={{ color: '#2563eb' }}>{slotData.data.converted || 0}</div>
              <div className="datum-label">Converted</div>
            </div>
            <div className="slot-datum">
              <div className="datum-val" style={{ color: 'var(--red)' }}>{slotData.data.unanswered || 0}</div>
              <div className="datum-label">Unanswered</div>
            </div>
            <div className="slot-datum">
              <div className="datum-val" style={{ color: 'var(--amber)' }}>{slotData.data.ignored || 0}</div>
              <div className="datum-label">Ignored</div>
            </div>
            <div className="slot-datum">
              <div className="datum-val" style={{ color: 'var(--purple)' }}>{slotData.data.salesPoints || 0}</div>
              <div className="datum-label">Sales Pts</div>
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
          <button className="btn btn-primary btn-sm" onClick={handleSubmit}>
            <Send size={14} /> Submit Audit
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => onMiss(slot.id)}>
            <AlertTriangle size={14} /> Mark Missed
          </button>
        </div>
      )}
    </div>
  )
}
