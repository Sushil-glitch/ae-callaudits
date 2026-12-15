import { useState } from 'react'
import { AlertTriangle, Clock, ArrowUp } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import EmployeeSelect from '../../components/EmployeeSelect'

export default function ManagerEscalations() {
  const { user } = useAuth()
  const { getStore, escalateEmployee } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const employees = store.users.filter(u => u.role === 'EMPLOYEE' || u.role === 'employee')
  const [empId, setEmpId] = useState('')
  const selectedEmpId = empId || employees[0]?.id || ''
  const [reason, setReason] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')

  const counts = {
    ALL: store.escalations.length,
    Open: store.escalations.filter(e => e.status === 'Open').length,
    Resolved: store.escalations.filter(e => e.status === 'Resolved').length,
    Declined: store.escalations.filter(e => e.status === 'Declined').length,
  }
  const filteredEscalations = statusFilter === 'ALL'
    ? store.escalations
    : store.escalations.filter(e => e.status === statusFilter)

  async function handleCreate(e) {
    e.preventDefault()
    if (!selectedEmpId || !reason.trim()) {
      addToast('Select an employee and enter an escalation reason.', 'warning')
      return
    }
    try {
      await escalateEmployee(selectedEmpId, user.name, reason.trim())
      setReason('')
      addToast('Escalation submitted — Super Admin notified via email for approval.', 'info')
    } catch (err) {
      addToast(err.message || 'Failed to submit escalation.', 'error')
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><AlertTriangle size={24} /> Team Escalations</div>
          <div className="page-subtitle">Escalate repeated SLA misses or underperformance to Super Admin</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-header"><div className="card-title">Create Escalation</div></div>
        <form onSubmit={handleCreate}>
          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label">Employee</label>
              <EmployeeSelect employees={employees} value={selectedEmpId} onChange={setEmpId} />
            </div>
            <div className="field-group">
              <label className="field-label">Reason</label>
              <input placeholder="e.g. Missed 2 consecutive audit slots" value={reason} onChange={e => setReason(e.target.value)} />
            </div>
          </div>
          <button type="submit" className="btn btn-red btn-sm"><ArrowUp size={14} /> Escalate Employee</button>
        </form>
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
        <div className="empty-state">
          {statusFilter === 'ALL' ? 'No escalations recorded.' : 'No escalations match this status.'}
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
                  <div className="avatar" style={{ background: esc.status === 'Resolved' ? 'var(--green)' : 'var(--red)' }}>{empName[0]}</div>
                  <div>
                    <div className="escalation-name">{empName}</div>
                    <div className="escalation-time"><Clock size={13} /> {esc.date} at {esc.time} &middot; By {byName}</div>
                  </div>
                </div>
                <span className={`badge ${esc.status === 'Resolved' ? 'badge-done' : esc.status === 'Declined' ? 'badge-warning' : 'badge-missed'}`}>
                  {esc.status === 'Resolved' ? 'Accepted & Sent' : esc.status === 'Declined' ? 'Declined' : 'Pending Approval'}
                </span>
              </div>
              <div className="escalation-note">
                <span><strong>Reason:</strong> {esc.reason}</span>
                {esc.resolutionNote && <span><strong>Note:</strong> {esc.resolutionNote}</span>}
                <span style={{ fontSize: 12, fontWeight: 600, color: esc.status === 'Resolved' ? 'var(--green)' : esc.status === 'Declined' ? 'var(--amber)' : 'var(--text-muted)' }}>
                  {esc.status === 'Resolved'
                    ? 'Email sent to employee (CC sent to manager).'
                    : esc.status === 'Declined'
                      ? 'Declined by Super Admin — no email sent.'
                      : 'Pending Super Admin approval — email not sent yet.'}
                </span>
              </div>
            </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
