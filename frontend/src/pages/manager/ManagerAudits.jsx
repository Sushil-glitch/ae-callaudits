import { useState } from 'react'
import { ClipboardList, Check, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { getDateOffset } from '../../services/mockStore'

export default function ManagerAudits() {
  const { user } = useAuth()
  const { getStore, reviewCorrection } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const [dateFilter, setDateFilter] = useState(getDateOffset(0))
  const [empFilter, setEmpFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const employees = store.users.filter(u => u.role === 'EMPLOYEE' || u.role === 'employee')
  const rows = []

  employees
    .filter(e => empFilter === 'all' || e.id === empFilter)
    .forEach(emp => {
      const rec = store.audits[`${emp.id}_${dateFilter}`]
      store.config.slots.forEach(slot => {
        const sd = rec?.slots?.[slot.id] || { status: 'pending', data: {} }
        if (statusFilter === 'all' || sd.status === statusFilter) {
          rows.push({
            empName: emp.name,
            avatarColor: emp.avatarColor,
            slotLabel: slot.label,
            status: sd.status,
            calls: sd.data?.totalCalls || 0,
            answered: sd.data?.answered || 0,
            converted: sd.data?.converted || 0,
            sales: sd.data?.salesPoints || 0,
            at: sd.at || '—',
          })
        }
      })
    })

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><ClipboardList size={24} /> Audit Monitoring &amp; Review</div>
          <div className="page-subtitle">Inspect slot submissions across dates and review correction requests</div>
        </div>
      </div>

      <div className="filter-bar">
        <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} />
        <select value={empFilter} onChange={e => setEmpFilter(e.target.value)}>
          <option value="all">All Employees</option>
          {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="missed">Missed</option>
          <option value="pending">Pending</option>
        </select>
      </div>

      <div className="tbl-wrap" style={{ marginBottom: 28 }}>
        <table className="tbl">
          <thead>
            <tr><th>Employee</th><th>Slot</th><th>Status</th><th>Calls</th><th>Answered</th><th>Converted</th><th>Sales Pts</th><th>Time</th></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>
                  <div className="cell-with-avatar">
                    <div className="avatar-sm" style={{ background: r.avatarColor }}>{r.empName[0]}</div>
                    <strong>{r.empName}</strong>
                  </div>
                </td>
                <td>{r.slotLabel}</td>
                <td><span className={`status-badge ${r.status}`}>{r.status}</span></td>
                <td>{r.calls}</td>
                <td>{r.answered}</td>
                <td>{r.converted}</td>
                <td>{r.sales}</td>
                <td style={{ color: 'var(--text-muted)' }}>{r.at}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section-head"><div className="section-title">Correction Requests ({store.correctionRequests.length})</div></div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr><th>Employee</th><th>Date / Slot</th><th>Proposed Calls</th><th>Reason</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            {store.correctionRequests.length === 0 ? (
              <tr><td colSpan="6" className="tbl-empty">No correction requests.</td></tr>
            ) : store.correctionRequests.map(c => {
              const emp = store.users.find(u => u.id === c.userId)
              return (
                <tr key={c.id}>
                  <td><strong>{emp?.name || c.userId}</strong></td>
                  <td>{c.date} &middot; {c.slotId.toUpperCase()}</td>
                  <td style={{ fontWeight: 700 }}>{c.proposedCalls}</td>
                  <td>{c.reason}</td>
                  <td><span className={`badge ${c.status === 'Approved' ? 'badge-done' : c.status === 'Rejected' ? 'badge-missed' : 'badge-warning'}`}>{c.status}</span></td>
                  <td>
                    {c.status === 'Pending' ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-green btn-xs" onClick={() => { reviewCorrection(c.id, true, user.name); addToast('Correction approved.', 'success') }}>
                          <Check size={13} /> Approve
                        </button>
                        <button className="btn btn-red btn-xs" onClick={() => { reviewCorrection(c.id, false, user.name); addToast('Correction rejected.', 'info') }}>
                          <X size={13} /> Reject
                        </button>
                      </div>
                    ) : <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Reviewed by {c.reviewedBy}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
