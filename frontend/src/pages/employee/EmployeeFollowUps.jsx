import { useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import FollowUps from '../../components/FollowUps'

export default function EmployeeFollowUps() {
  const { user } = useAuth()
  const { getStore, addFollowup, completeFollowup, deleteFollowup } = useData()
  const { addToast } = useToast()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('All')

  const store = getStore()
  const mine = store.followups
    .filter(f => f.userId === user.id)
    .filter(f => status === 'All' || f.status === status)
    .filter(f => !search.trim() || f.contact.toLowerCase().includes(search.toLowerCase()) || (f.notes || '').toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><RefreshCw size={24} /> Client Follow-ups</div>
          <div className="page-subtitle">Manage all pending and completed client callbacks</div>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 300 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
          <input style={{ paddingLeft: 32, width: '100%' }} placeholder="Search contact or notes..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="All">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      <FollowUps
        followups={mine}
        onAdd={async (c, n, p) => {
          try {
            await addFollowup(user.id, c, n, p)
            addToast('Follow-up added.', 'success')
          } catch (err) {
            addToast(err.message || 'Failed to add follow-up.', 'error')
          }
        }}
        onComplete={async (id) => {
          try {
            await completeFollowup(id)
            addToast('Follow-up completed.', 'success')
          } catch (err) {
            addToast(err.message || 'Failed to complete follow-up.', 'error')
          }
        }}
        onDelete={async (id) => {
          try {
            await deleteFollowup(id)
            addToast('Follow-up removed.', 'info')
          } catch (err) {
            addToast(err.message || 'Failed to delete follow-up.', 'error')
          }
        }}
      />
    </div>
  )
}
