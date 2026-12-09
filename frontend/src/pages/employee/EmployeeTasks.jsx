import { useState } from 'react'
import { ClipboardList } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'

export default function EmployeeTasks() {
  const { user } = useAuth()
  const { getStore, updateTaskStatus } = useData()
  const { addToast } = useToast()
  const [filter, setFilter] = useState('All')

  const store = getStore()
  const myTasks = store.tasks
    .filter(t => t.assigneeId === user.id)
    .filter(t => filter === 'All' || t.status === filter)

  function handleStatus(taskId, nextStatus) {
    updateTaskStatus(taskId, nextStatus)
    addToast(`Task updated to ${nextStatus}.`, 'success')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><ClipboardList size={24} /> Assigned Tasks</div>
          <div className="page-subtitle">Tasks assigned by your manager</div>
        </div>
        <select style={{ width: 'auto' }} value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="All">All Tasks</option>
          <option value="Pending">Pending</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {myTasks.length === 0 ? (
        <div className="empty-state big">
          <ClipboardList size={40} />
          <h3>No Tasks Found</h3>
          <p>No assigned tasks match the selected status.</p>
        </div>
      ) : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Task</th><th>Priority</th><th>Due Date</th><th>Status</th><th>Update</th></tr>
            </thead>
            <tbody>
              {myTasks.map(t => (
                <tr key={t.id}>
                  <td style={{ fontWeight: 600 }}>{t.title}</td>
                  <td><span className={`badge ${t.priority === 'High' ? 'badge-missed' : 'badge-warning'}`}>{t.priority}</span></td>
                  <td>{t.dueDate}</td>
                  <td><span className={`badge ${t.status === 'Completed' ? 'badge-done' : t.status === 'In Progress' ? 'badge-primary' : 'badge-pending'}`}>{t.status}</span></td>
                  <td>
                    <select
                      style={{ width: 'auto', padding: '5px 10px', fontSize: 12.5 }}
                      value={t.status}
                      onChange={e => handleStatus(t.id, e.target.value)}
                    >
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
