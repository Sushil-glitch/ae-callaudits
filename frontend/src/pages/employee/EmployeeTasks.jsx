import { useState, useEffect } from 'react'
import { ClipboardList, Upload, Download, Trash2, Paperclip } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { apiFetch, getApiBase, getAccessToken } from '../../services/api'

export default function EmployeeTasks() {
  const { user } = useAuth()
  const { getStore, updateTaskStatus } = useData()
  const { addToast } = useToast()
  const [filter, setFilter] = useState('All')
  const [notes, setNotes] = useState({})
  const [files, setFiles] = useState([])
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    apiFetch('/files')
      .then(r => setFiles(r.files || []))
      .catch(err => addToast(err.message || 'Failed to load attachments.', 'error'))
  }, [addToast])

  async function handleFileUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      addToast('Max file size is 5 MB.', 'warning')
      return
    }
    setUploading(true)
    try {
      const contentBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = reject
        reader.readAsDataURL(file)
      })
      const res = await apiFetch('/files/upload', {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, mimeType: file.type || 'application/pdf', contentBase64 }),
      })
      setFiles(prev => [res.attachment, ...prev])
      addToast('File saved to Neon database.', 'success')
    } catch (err) {
      addToast(err.message || 'Upload failed.', 'error')
    } finally {
      setUploading(false)
    }
  }

  async function handleDownload(f) {
    try {
      const res = await fetch(`${getApiBase()}/files/${f.id}/download`, {
        headers: { Authorization: `Bearer ${getAccessToken()}` },
        credentials: 'include',
      })
      if (!res.ok) return addToast('Download failed.', 'error')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = f.fileName
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      addToast(err.message || 'Download failed.', 'error')
    }
  }

  async function handleDeleteFile(id) {
    if (!window.confirm('Delete this attachment?')) return
    try {
      await apiFetch(`/files/${id}`, { method: 'DELETE' })
      setFiles(prev => prev.filter(f => f.id !== id))
      addToast('Attachment deleted.', 'info')
    } catch (err) {
      addToast(err.message || 'Failed to delete attachment.', 'error')
    }
  }

  const store = getStore()
  const myTasks = store.tasks
    .filter(t => t.assigneeId === user.id)
    .filter(t => filter === 'All' || t.status === filter)
  const importedExtIds = new Set(store.tasks.map(t => t.externalRecordId).filter(Boolean))
  const wbTasks = (store.myWorkbook?.tasks || []).filter(wt => !wt?.id || !importedExtIds.has(`wb_task_${wt.id}`))

  async function handleStatus(taskId, nextStatus) {
    try {
      const comment = (notes[taskId] || '').trim()
      await updateTaskStatus(taskId, nextStatus, comment)
      if (comment) setNotes(prev => ({ ...prev, [taskId]: '' }))
      addToast(nextStatus === 'Completed' ? 'Task marked as Completed — Done!' : `Task updated to ${nextStatus}.`, 'success')
    } catch (err) {
      addToast(err.message || 'Failed to update task status.', 'error')
    }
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
              {myTasks.map(t => {
                const latestNote = Array.isArray(t.updates) && t.updates.length > 0 ? t.updates[t.updates.length - 1]?.comment : null
                return (
                <tr key={t.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{t.title}</div>
                    {latestNote && <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>Note: {latestNote}</div>}
                  </td>
                  <td><span className={`badge ${t.priority === 'High' ? 'badge-missed' : 'badge-warning'}`}>{t.priority}</span></td>
                  <td>{t.dueDate}</td>
                  <td><span className={`badge ${t.status === 'Completed' ? 'badge-done' : t.status === 'In Progress' ? 'badge-primary' : 'badge-pending'}`}>{t.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        style={{ width: 140, padding: '5px 8px', fontSize: 12 }}
                        placeholder="Work note..."
                        value={notes[t.id] || ''}
                        onChange={e => setNotes(prev => ({ ...prev, [t.id]: e.target.value }))}
                      />
                      <select
                        style={{ width: 'auto', padding: '5px 10px', fontSize: 12.5 }}
                        value={t.status}
                        onChange={e => handleStatus(t.id, e.target.value)}
                      >
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                      </select>
                    </div>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {wbTasks.length > 0 && (
        <div className="card" style={{ marginTop: 24 }}>
          <div className="card-header">
            <div className="card-title"><ClipboardList size={17} /> Synced WorkBook Tasks ({wbTasks.length})</div>
            <span className="badge badge-info">Read-only from WorkBook</span>
          </div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr><th>Task</th><th>Priority</th><th>Due Date</th><th>Status</th></tr>
              </thead>
              <tbody>
                {wbTasks.map((wt, idx) => (
                  <tr key={wt.id || idx}>
                    <td style={{ fontWeight: 600 }}>{wt.title || wt.name || 'Task'}</td>
                    <td>{wt.priority || '—'}</td>
                    <td>{wt.dueDate ? String(wt.dueDate).slice(0, 10) : '—'}</td>
                    <td><span className="badge badge-pending">{wt.status || 'OPEN'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card" style={{ marginTop: 24 }}>
        <div className="card-header">
          <div className="card-title"><Paperclip size={17} /> Proof Attachments (Stored in Neon DB)</div>
          <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> {uploading ? 'Uploading...' : 'Upload File'}
            <input type="file" hidden accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx" onChange={handleFileUpload} disabled={uploading} />
          </label>
        </div>
        {files.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No proof files uploaded yet (PDF, PNG, JPG, CSV, XLSX up to 5 MB).</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {files.map(f => (
              <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', borderRadius: 8, background: 'var(--surface-subtle)', fontSize: 13 }}>
                <span><strong>{f.fileName}</strong> <span style={{ color: 'var(--text-muted)' }}>({Math.round(f.sizeBytes / 1024)} KB)</span></span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-outline btn-xs" onClick={() => handleDownload(f)}><Download size={13} /> Download</button>
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleDeleteFile(f.id)} aria-label="Delete file"><Trash2 size={13} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
