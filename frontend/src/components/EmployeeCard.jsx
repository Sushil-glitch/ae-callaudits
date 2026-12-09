import { ArrowUp, Zap, Clock, CheckCircle, XCircle } from 'lucide-react'
import ENV from '../config/env'
import { calcPercentage } from '../utils/helpers'

export default function EmployeeCard({ summary, onEscalate, onTrigger, detailed = false }) {
  const { userId, name, avatarColor, calls, answered, converted, unanswered, sales, done, totalSlots = 4, data, escalations = [] } = summary
  const color = avatarColor || ENV.AVATAR_COLORS[name] || '#2563eb'
  const pct = calcPercentage(done, totalSlots)
  const barColor = pct >= 75 ? 'var(--green)' : pct >= 50 ? 'var(--amber)' : 'var(--red)'
  const hasEsc = escalations.length > 0
  const hasTrig = data.triggers && data.triggers.length > 0

  return (
    <div className="ecard">
      <div className="ecard-top">
        <div className="ecard-user">
          <div className="ecard-av" style={{ background: color }}>{name[0]}</div>
          <div>
            <div className="ecard-name">
              {name}
              {hasEsc && <span className="flag flag-esc">Escalated</span>}
              {hasTrig && <span className="flag flag-trig">Triggered</span>}
            </div>
            <div className="ecard-sub">Call Auditor</div>
          </div>
        </div>
        <div className="ecard-stat">
          <div className="big">{calls}</div>
          <div className="small">total calls</div>
        </div>
      </div>

      <div className="ecard-body">
        <div className="ecard-metrics">
          <div className="ecard-m">
            <div className="mv" style={{ color: 'var(--green)' }}>{answered}</div>
            <div className="ml">Answered</div>
          </div>
          <div className="ecard-m">
            <div className="mv" style={{ color: 'var(--primary)' }}>{converted}</div>
            <div className="ml">Converted</div>
          </div>
          <div className="ecard-m">
            <div className="mv" style={{ color: 'var(--red)' }}>{unanswered}</div>
            <div className="ml">Unanswered</div>
          </div>
          <div className="ecard-m">
            <div className="mv" style={{ color: 'var(--purple)' }}>{sales}</div>
            <div className="ml">Sales Pts</div>
          </div>
        </div>

        <div className="progress-info">
          <span>Slots completed</span>
          <span style={{ fontWeight: 700 }}>{done}/{totalSlots} ({pct}%)</span>
        </div>
        <div className="progress-track">
          <div className="progress-bar" style={{ width: `${pct}%`, background: barColor }} />
        </div>

        {detailed && (
          <div className="ecard-slots" style={{ marginTop: 14 }}>
            {ENV.TIME_SLOTS.map(sl => {
              const sd = data.slots[sl.id]
              let info = null
              if (sd.status === 'submitted') {
                info = <span style={{ color: 'var(--ink-secondary)', fontSize: 12 }}>
                  Calls: {sd.data.totalCalls} &middot; Ans: {sd.data.answered} &middot; Conv: {sd.data.converted} &middot; Sales: {sd.data.salesPoints}
                </span>
              } else if (sd.status === 'missed') {
                const cls = sd.missApproved === null ? 'waiting' : sd.missApproved ? 'ok' : 'no'
                const lbl = sd.missApproved === null ? 'Pending' : sd.missApproved ? 'Approved' : 'Rejected'
                const Ico = sd.missApproved === null ? Clock : sd.missApproved ? CheckCircle : XCircle
                info = <div className={`miss-box ${cls}`} style={{ margin: 0, padding: '6px 8px', fontSize: 12 }}>
                  <Ico size={14} /><div><strong>{lbl}:</strong> {sd.missReason}</div>
                </div>
              } else {
                info = <span style={{ color: 'var(--ink-muted)', fontSize: 12 }}>Not yet submitted</span>
              }

              return (
                <div className="ecard-slot-row" key={sl.id}>
                  <span className="ecard-slot-time">{sl.label}</span>
                  <span className="ecard-slot-info">{info}</span>
                  <span className={`badge ${sd.status === 'submitted' ? 'badge-done' : sd.status === 'missed' ? 'badge-missed' : 'badge-pending'}`}>
                    {sd.status === 'submitted' ? 'Done' : sd.status === 'missed' ? 'Missed' : 'Pending'}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="ecard-foot">
        <button className="btn btn-red btn-xs" onClick={() => onEscalate(userId || name)}>
          <ArrowUp size={14} /> Escalate
        </button>
        <button className="btn btn-amber btn-xs" onClick={() => onTrigger(userId || name)}>
          <Zap size={14} /> Trigger
        </button>
      </div>
    </div>
  )
}
