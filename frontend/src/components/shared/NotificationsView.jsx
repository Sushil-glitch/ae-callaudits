import { Bell, CheckCheck, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'

export default function NotificationsView() {
  const { user } = useAuth()
  const { getStore, markNotificationRead, markAllNotificationsRead, clearReadNotifications } = useData()
  const { addToast } = useToast()

  const store = getStore()
  const myNotifs = store.notifications.filter(n => n.userId === user.id)
  const unreadCount = myNotifs.filter(n => !n.read).length
  const readCount = myNotifs.length - unreadCount

  async function handleMarkAll() {
    try {
      await markAllNotificationsRead(user.id)
      addToast('All notifications marked as read.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to mark notifications read.', 'error')
    }
  }

  async function handleMarkOne(id) {
    try {
      await markNotificationRead(id)
      addToast('Notification marked as read.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to mark notification read.', 'error')
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Bell size={24} /> Notifications</div>
          <div className="page-subtitle">Alerts, task assignments, and approval updates</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {unreadCount > 0 && (
            <button className="btn btn-outline btn-sm" onClick={handleMarkAll}>
              <CheckCheck size={15} /> Mark All Read ({unreadCount})
            </button>
          )}
          {readCount > 0 && (
            <button
              className="btn btn-outline btn-sm"
              onClick={async () => {
                try {
                  await clearReadNotifications()
                  addToast('Cleared read notifications.', 'info')
                } catch (err) {
                  addToast(err.message || 'Failed to clear notifications.', 'error')
                }
              }}
            >
              <Trash2 size={14} /> Clear Read ({readCount})
            </button>
          )}
        </div>
      </div>

      {myNotifs.length === 0 ? (
        <div className="empty-state big">
          <Bell size={40} />
          <h3>No Notifications</h3>
          <p>You are all caught up.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {myNotifs.map(n => (
            <div
              key={n.id}
              className="card"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                borderLeft: `4px solid ${n.type === 'error' ? 'var(--red)' : n.type === 'warning' ? 'var(--amber)' : n.type === 'success' ? 'var(--green)' : 'var(--primary)'}`,
                opacity: n.read ? 0.72 : 1,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 14.5 }}>{n.title}</strong>
                  {!n.read && <span className="badge badge-primary">New</span>}
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 3 }}>{n.message}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>{n.at}</div>
              </div>
              {!n.read ? (
                <button className="btn btn-outline btn-xs" onClick={() => handleMarkOne(n.id)}>
                  Mark Read
                </button>
              ) : (
                <span className="badge badge-done" style={{ fontSize: 11 }}>Read</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
