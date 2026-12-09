import { useState } from 'react'
import { RefreshCw, Plus, Search } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { getDateOffset } from '../../services/mockStore'

export default function ManagerFollowupsTasks() {
  const { user } = useAuth()
  const { getStore, assignTask } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const employees = store.users.filter(u => u.role === 'EMPLOYEE' || u.role === 'employee')
  const [assigneeId, setAssigneeId] = useState('')
  const selectedAssignee = assigneeId || employees[0]?.id || ''
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState('Medium')
  const [dueDate, setDueDate] = useState(getDateOffset(0))
  const [search, setSearch] = useState('')

  async function handleAssign(e) {
    e.preventDefault()
    if (!selectedAssignee || !title.trim()) {
      addToast('Please select an employee and enter a task title.', 'warning')
      return
    }
    await assignTask(selectedAssignee, user.id, title.trim(), priority, dueDate)
    setTitle('')
    addToast('Task assigned to employee.', 'success')
  }

  const filteredFollowups = store.followups.filter(f =>
    !search.trim() || f.contact.toLowerCase().includes(search.toLowerCase()) || (f.notes || '').toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><RefreshCw size={24} /> Follow-ups &amp; Task Assignment</div>
          <div className="page-subtitle">Monitor client follow-ups and assign action items to your team</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-header"><div className="card-title">Assign New Task</div></div>
        <form onSubmit={handleAssign}>
          <div className="form-grid-3">
            <div className="field-group">
              <label className="field-label">Employee</label>
              <select value={selectedAssignee} onChange={e => setAssigneeId(e.target.value)}>
                {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
            <div className="field-group">
              <label className="field-label">Priority</label>
              <select value={priority} onChange={e => setPriority(e.target.value)}>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div className="field-group">
              <label className="field-label">Due Date</label>
              <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input style={{ flex: 1, minWidth: 220 }} placeholder="Task description..." value={title} onChange={e => setTitle(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm"><Plus size={14} /> Assign Task</button>
          </div>
        </form>
      </div>

      <div className="section-head"><div className="section-title">Assigned Tasks ({store.tasks.length})</div></div>
      <div className="tbl-wrap" style={{ marginBottom: 28 }}>
        <table className="tbl">
          <thead><tr><th>Employee</th><th>Task</th><th>Priority</th><th>Due</th><th>Status</th></tr></thead>
          <tbody>
            {store.tasks.map(t => {
              const emp = store.users.find(u => u.id === t.assigneeId)
              return (
                <tr key={t.id}>
                  <td><strong>{emp?.name || t.assigneeId}</strong></td>
                  <td>{t.title}</td>
                  <td><span className={`badge ${t.priority === 'High' ? 'badge-missed' : 'badge-warning'}`}>{t.priority}</span></td>
                  <td>{t.dueDate}</td>
                  <td><span className={`badge ${t.status === 'Completed' ? 'badge-done' : 'badge-pending'}`}>{t.status}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="section-head">
        <div className="section-title">All Team Follow-ups ({filteredFollowups.length})</div>
        <div style={{ position: 'relative', width: 250 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
          <input style={{ paddingLeft: 30 }} placeholder="Search follow-ups..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Employee</th><th>Contact</th><th>Notes</th><th>Status</th><th>Time</th></tr></thead>
          <tbody>
            {filteredFollowups.length === 0 ? (
              <tr><td colSpan="5" className="tbl-empty">No follow-ups found.</td></tr>
            ) : filteredFollowups.map(f => {
              const emp = store.users.find(u => u.id === f.userId)
              return (
                <tr key={f.id}>
                  <td>
                    <div className="cell-with-avatar">
                      <div className="avatar-sm" style={{ background: emp?.avatarColor || '#2563EB' }}>{emp?.name?.[0] || 'E'}</div>
                      <strong>{emp?.name || 'Employee'}</strong>
                    </div>
                  </td>
                  <td>{f.contact}</td>
                  <td>{f.notes || '—'}</td>
                  <td><span className={`badge ${f.status === 'Completed' ? 'badge-done' : 'badge-pending'}`}>{f.status}</span></td>
                  <td style={{ color: 'var(--text-muted)' }}>{f.at}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
