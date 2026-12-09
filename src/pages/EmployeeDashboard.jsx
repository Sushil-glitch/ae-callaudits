import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Phone, CheckCircle, Target, AlertTriangle, Clock, RefreshCw, Megaphone, Flame } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import MetricCard from '../components/MetricCard'
import SlotCard from '../components/SlotCard'
import FollowUps from '../components/FollowUps'
import Modal from '../components/Modal'
import { ProgressRing } from '../components/charts/Charts'
import { formatDate, getGreeting, calcPercentage } from '../utils/helpers'
import { getDateOffset } from '../services/mockStore'

export default function EmployeeDashboard() {
  const { user } = useAuth()
  const { getStore, getEmpAudit, submitSlot, markMissed, addFollowup, completeFollowup, deleteFollowup } = useData()
  const { addToast } = useToast()
  const [missModal, setMissModal] = useState({ open: false, slotId: null })
  const [missReason, setMissReason] = useState('')

  const store = getStore()
  const today = getDateOffset(0)
  const empAudit = getEmpAudit(user.id, today)
  const myFollowups = store.followups.filter(f => f.userId === user.id && f.date === today)
  const latestAnn = store.announcements[0]

  let totalCalls = 0, totalAnswered = 0, totalConverted = 0, totalUnanswered = 0, slotsCompleted = 0
  store.config.slots.forEach(s => {
    const sd = empAudit.slots[s.id]
    if (sd?.status === 'submitted') {
      slotsCompleted++
      totalCalls += Number(sd.data.totalCalls || 0)
      totalAnswered += Number(sd.data.answered || 0)
      totalConverted += Number(sd.data.converted || 0)
      totalUnanswered += Number(sd.data.unanswered || 0)
    }
  })

  const nextUpSlot = store.config.slots.find(s => empAudit.slots[s.id]?.status === 'pending')?.id
  const dailyTarget = Math.round((store.config.dailyCallTarget || 160) / Math.max(store.users.filter(u => u.role === 'employee').length, 1))
  const remainingCalls = Math.max(0, dailyTarget - totalCalls)

  function handleSubmitSlot(slotId, formData) {
    const calls = parseInt(formData.totalCalls, 10)
    if (!calls || calls <= 0) {
      addToast('Please enter total calls greater than 0.', 'warning')
      return
    }
    const res = submitSlot(user.id, slotId, formData, today)
    if (res?.success === false) {
      addToast(res.error, 'error')
      return
    }
    addToast('Audit data submitted successfully.', 'success')
  }

  function handleMarkMissed(slotId) {
    setMissModal({ open: true, slotId })
    setMissReason('')
  }

  function handleSendMiss() {
    if (!missReason.trim()) {
      addToast('Please provide a reason for missing this slot.', 'warning')
      return
    }
    const res = markMissed(user.id, missModal.slotId, missReason.trim(), today)
    setMissModal({ open: false, slotId: null })
    if (res?.success === false) {
      addToast(res.error, 'error')
      return
    }
    addToast('Missed slot reason submitted. Awaiting manager approval.', 'info')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title">{getGreeting()}, {user.name}</div>
          <div className="page-subtitle">{formatDate()} &middot; Daily Target: <strong className="tabular">{dailyTarget}</strong> calls</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="badge badge-done"><Flame size={13} /> 5-Day On-Time Streak</span>
          <Link to="/employee/history" className="btn btn-outline btn-sm">Audit History</Link>
          <Link to="/employee/tasks" className="btn btn-primary btn-sm">My Tasks</Link>
        </div>
      </div>

      {latestAnn && (
        <div className="card" style={{ marginBottom: 20, background: 'var(--primary-subtle)', borderColor: 'var(--primary-border)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <Megaphone size={18} color="var(--primary)" style={{ flexShrink: 0 }} />
          <div style={{ fontSize: 13.5 }}>
            <strong>{latestAnn.title}:</strong> {latestAnn.body}
          </div>
        </div>
      )}

      <div className="metrics">
        <MetricCard label="Total Calls" value={totalCalls} delta="+8%" sub={`${slotsCompleted}/${store.config.slots.length} slots done`} icon={Phone} bgColor="var(--primary-subtle)" fgColor="var(--primary)" sparkline={[28, 34, 31, 40, 38, 42, totalCalls || 45]} />
        <MetricCard label="Answered" value={totalAnswered} delta="+4%" sub={`${calcPercentage(totalAnswered, totalCalls)}% pick rate`} icon={CheckCircle} bgColor="var(--success-bg)" fgColor="var(--success)" sparkline={[18, 22, 24, 29, 27, 30, totalAnswered || 32]} />
        <MetricCard label="Converted" value={totalConverted} delta="+6%" sub={`${calcPercentage(totalConverted, totalAnswered)}% conversion`} icon={Target} bgColor="var(--purple-subtle)" fgColor="var(--purple)" sparkline={[6, 8, 7, 10, 9, 11, totalConverted || 12]} />
        <MetricCard label="Unanswered" value={totalUnanswered} delta="-2%" sub={`${calcPercentage(totalUnanswered, totalCalls)}% missed`} icon={AlertTriangle} bgColor="var(--error-bg)" fgColor="var(--error)" sparkline={[12, 11, 10, 9, 9, 8, totalUnanswered || 8]} />
      </div>

      <div className="form-grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <div className="card-header">
            <div className="card-title"><Clock size={17} /> Today&apos;s Schedule</div>
            <span className="badge badge-info">{slotsCompleted}/{store.config.slots.length} Completed</span>
          </div>
          <div className="timeline-list">
            {store.config.slots.map(s => {
              const st = empAudit.slots[s.id]?.status || 'pending'
              const isNext = s.id === nextUpSlot
              const dotColor = st === 'submitted' ? 'var(--success)' : st === 'missed' ? 'var(--error)' : isNext ? 'var(--primary)' : 'var(--text-muted)'
              return (
                <div key={s.id} className={`timeline-item ${isNext ? 'next-up' : ''}`}>
                  <span className="timeline-dot" style={{ background: dotColor }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{s.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Deadline {s.deadline}</div>
                  </div>
                  {isNext && <span className="badge badge-primary">Next Up</span>}
                  {!isNext && <span className={`status-badge ${st}`}>{st}</span>}
                </div>
              )
            })}
          </div>
        </div>

        <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
          <ProgressRing value={totalCalls} max={dailyTarget} size={132} strokeWidth={11} label="Daily Goal" />
          <div style={{ flex: 1, minWidth: 160, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 15, fontWeight: 800 }}>Daily Performance Ring</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Target</span>
              <strong className="tabular">{dailyTarget} calls</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Achieved</span>
              <strong className="tabular" style={{ color: 'var(--success)' }}>{totalCalls} calls</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Remaining</span>
              <strong className="tabular" style={{ color: 'var(--primary)' }}>{remainingCalls} calls</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="section-head">
        <div className="section-title"><Clock size={18} /> Audit Time Slots</div>
      </div>

      <div className="slots">
        {store.config.slots.map(slot => (
          <SlotCard
            key={slot.id}
            slot={slot}
            isNextUp={slot.id === nextUpSlot}
            slotData={empAudit.slots[slot.id] || { status: 'pending', data: {}, missReason: '', missApproved: null }}
            onSubmit={handleSubmitSlot}
            onMiss={handleMarkMissed}
          />
        ))}
      </div>

      <div className="section-head">
        <div className="section-title">
          <RefreshCw size={18} /> Today&apos;s Follow-ups
          <span className="count-badge">{myFollowups.length}</span>
        </div>
      </div>

      <FollowUps
        followups={myFollowups}
        onAdd={(c, n, p) => { addFollowup(user.id, c, n, p); addToast('Follow-up added.', 'success') }}
        onComplete={(id) => { completeFollowup(id); addToast('Follow-up marked as completed.', 'success') }}
        onDelete={deleteFollowup}
      />

      <Modal
        open={missModal.open}
        onClose={() => setMissModal({ open: false, slotId: null })}
        title="Report Missed Slot"
        description="Your reason will be sent to the manager for approval."
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setMissModal({ open: false, slotId: null })}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSendMiss}>Submit Reason</button>
          </>
        }
      >
        <div className="field-group">
          <span className="field-label">Reason for missing</span>
          <textarea
            placeholder="Describe why you could not complete this slot on time..."
            value={missReason}
            onChange={e => setMissReason(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  )
}
