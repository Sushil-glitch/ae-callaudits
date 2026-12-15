import { useState } from 'react'
import { Megaphone, Send, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import FilterSelect from '../FilterSelect'

export default function AnnouncementsView({ canPost = false }) {
  const { user } = useAuth()
  const { getStore, postAnnouncement, deleteAnnouncement } = useData()
  const { addToast } = useToast()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [audience, setAudience] = useState('all')

  const store = getStore()

  async function handlePost(e) {
    e.preventDefault()
    if (title.trim().length < 2 || body.trim().length < 2) {
      addToast('Please enter both an announcement title and message.', 'warning')
      return
    }
    try {
      await postAnnouncement(user.id, title.trim(), body.trim(), audience)
      setTitle('')
      setBody('')
      addToast('Announcement published and notifications sent.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to publish announcement.', 'error')
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Megaphone size={24} /> Announcements</div>
          <div className="page-subtitle">Organization-wide updates and team notices</div>
        </div>
      </div>

      {canPost && (
        <div className="card" style={{ marginBottom: 24 }}>
          <div className="card-header">
            <div className="card-title">Publish Announcement</div>
          </div>
          <form onSubmit={handlePost}>
            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label">Title</label>
                <input placeholder="e.g. Q4 Audit SLA Update" value={title} onChange={e => setTitle(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">Audience</label>
                <FilterSelect
                  ariaLabel="Announcement audience"
                  value={audience}
                  onChange={setAudience}
                  options={[
                    { value: 'all', label: 'All Users' },
                    { value: 'employee', label: 'Employees Only' },
                    { value: 'manager', label: 'Managers Only' },
                  ]}
                />
              </div>
            </div>
            <div className="field-group">
              <label className="field-label">Message</label>
              <textarea placeholder="Write your announcement..." value={body} onChange={e => setBody(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary">
              <Send size={14} /> Publish Announcement
            </button>
          </form>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {store.announcements.length === 0 ? (
          <div className="empty-state">No announcements posted yet.</div>
        ) : store.announcements.map(a => {
          const author = store.users.find(u => u.id === a.authorId)
          const authorName = a.author?.name || author?.name || 'Admin'
          const postedAt = a.createdAt
            ? new Date(a.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
            : ''
          const canDelete = canPost && (user?.role === 'admin' || a.authorId === user?.id)
          return (
            <div key={a.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: 16 }}>{a.title}</strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>Audience: {a.audience}</span>
                  {canDelete && (
                    <button
                      type="button"
                      className="btn btn-red btn-xs"
                      aria-label={`Delete ${a.title}`}
                      onClick={async () => {
                        try {
                          await deleteAnnouncement(a.id)
                          addToast('Announcement deleted.', 'info')
                        } catch (err) {
                          addToast(err.message || 'Failed to delete announcement.', 'error')
                        }
                      }}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  )}
                </div>
              </div>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 10 }}>{a.body}</p>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Posted by {authorName}{postedAt ? ` · ${postedAt}` : ''}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
