import { useState } from 'react'
import { RefreshCw, Plus, Search, Check, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { getDateOffset } from '../../services/mockStore'
import EmployeeSelect from '../../components/EmployeeSelect'
import FilterSelect from '../../components/FilterSelect'

export default function ManagerFollowupsTasks() {
  const { user } = useAuth()
  const { getStore, assignTask, updateTaskStatus, deleteTask } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const employees = store.users.filter(u => u.role === 'EMPLOYEE' || u.role === 'employee')
  const [assigneeId, setAssigneeId] = useState('')
  const selectedAssignee = assigneeId || employees[0]?.id || ''
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState('Medium')
  const [dueDate, setDueDate] = useState(getDateOffset(0))
  const [search, setSearch] = useState('')
  const [taskStatusFilter, setTaskStatusFilter] = useState('ALL')
  const [taskSearch, setTaskSearch] = useState('')

  async function handleAssign(e) {
    e.preventDefault()
    if (!selectedAssignee || !title.trim()) {
      addToast('Please select an employee and enter a task title.', 'warning')
      return
    }
    try {
      await assignTask(selectedAssignee, user.id, title.trim(), priority, dueDate)
      setTitle('')
      addToast('Task assigned to employee.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to assign task.', 'error')
    }
  }

  const filteredTasks = store.tasks.filter(t => {
    if (taskStatusFilter !== 'ALL' && t.status !== taskStatusFilter) return false
    if (!taskSearch.trim()) return true
    const emp = store.users.find(u => u.id === t.assigneeId)
    const q = taskSearch.toLowerCase()
    return (t.title || '').toLowerCase().includes(q) || (emp?.name || '').toLowerCase().includes(q)
  })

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
              <EmployeeSelect employees={employees} value={selectedAssignee} onChange={setAssigneeId} />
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

      <div className="section-head" style={{ gap: 10, flexWrap: 'wrap' }}>
        <div className="section-title">Assigned Tasks ({filteredTasks.length})</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: 210 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
            <input style={{ paddingLeft: 30 }} placeholder="Search tasks or employee..." value={taskSearch} onChange={e => setTaskSearch(e.target.value)} />
          </div>
          <FilterSelect
            ariaLabel="Filter tasks by status"
            value={taskStatusFilter}
            onChange={setTaskStatusFilter}
            minWidth={145}
            options={[
              { value: 'ALL', label: 'All Statuses' },
              { value: 'Pending', label: 'Pending' },
              { value: 'In Progress', label: 'In Progress' },
              { value: 'Completed', label: 'Completed' },
            ]}
          />
        </div>
      </div>
      <div className="tbl-wrap" style={{ marginBottom: 28 }}>
        <table className="tbl">
          <thead><tr><th>Employee</th><th>Task</th><th>Priority</th><th>Due</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {filteredTasks.length === 0 ? (
              <tr><td colSpan="6" className="tbl-empty">No tasks match the current filter.</td></tr>
            ) : filteredTasks.map(t => {
              const emp = store.users.find(u => u.id === t.assigneeId)
              return (
                <tr key={t.id}>
                  <td><strong>{emp?.name || t.assignee?.name || t.assigneeId}</strong></td>
                  <td>{t.title}</td>
                  <td><span className={`badge ${t.priority === 'High' ? 'badge-missed' : 'badge-warning'}`}>{t.priority}</span></td>
                  <td>{t.dueDate}</td>
                  <td><span className={`badge ${t.status === 'Completed' ? 'badge-done' : t.status === 'In Progress' ? 'badge-primary' : 'badge-pending'}`}>{t.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {t.status !== 'Completed' && (
                        <button
                          type="button"
                          className="btn btn-green btn-xs"
                          onClick={async () => {
                            try {
                              await updateTaskStatus(t.id, 'Completed')
                              addToast('Task marked as Completed — Done!', 'success')
                            } catch (err) {
                              addToast(err.message || 'Failed to update task.', 'error')
                            }
                          }}
                        >
                          <Check size={12} /> Done
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-red btn-xs"
                        aria-label={`Delete task ${t.title}`}
                        onClick={async () => {
                          try {
                            await deleteTask(t.id)
                            addToast('Task deleted.', 'info')
                          } catch (err) {
                            addToast(err.message || 'Failed to delete task.', 'error')
                          }
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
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
