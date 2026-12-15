import { useState } from 'react'
import { History, Search } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'

export default function AuditHistory() {
  const { user } = useAuth()
  const { getStore } = useData()
  const store = getStore()

  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [sortOrder, setSortOrder] = useState('desc')

  const rows = []
  Object.values(store.audits)
    .filter(rec => rec.userId === user.id)
    .forEach(rec => {
      store.config.slots.forEach((slot, slotIdx) => {
        const sd = rec.slots[slot.id]
        if (!sd) return
        rows.push({
          date: rec.date,
          slotId: slot.id,
          slotOrder: slotIdx,
          slotLabel: slot.label,
          status: sd.status,
          calls: sd.data?.totalCalls || 0,
          answered: sd.data?.answered || 0,
          converted: sd.data?.converted || 0,
          salesPoints: sd.data?.salesPoints || 0,
          at: sd.at || '—',
          missReason: sd.missReason,
          missApproved: sd.missApproved,
        })
      })
    })

  const filtered = rows
    .filter(r => statusFilter === 'all' || r.status === statusFilter)
    .filter(r => !search.trim() || r.date.includes(search.trim()) || r.slotLabel.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const cmp = sortOrder === 'desc' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
      return cmp !== 0 ? cmp : (sortOrder === 'desc' ? b.slotOrder - a.slotOrder : a.slotOrder - b.slotOrder)
    })

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><History size={24} /> Audit History</div>
          <div className="page-subtitle">Filter and review your past and current slot submissions</div>
        </div>
      </div>

      <div className="filter-bar">
        <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 280 }}>
          <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
          <input
            style={{ paddingLeft: 32, width: '100%' }}
            placeholder="Search date or slot..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="missed">Missed</option>
          <option value="pending">Pending</option>
        </select>
        <select value={sortOrder} onChange={e => setSortOrder(e.target.value)}>
          <option value="desc">Newest First</option>
          <option value="asc">Oldest First</option>
        </select>
      </div>

      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Date</th>
              <th>Slot</th>
              <th>Status</th>
              <th>Calls</th>
              <th>Answered</th>
              <th>Converted</th>
              <th>Sales Pts</th>
              <th>Updated At</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan="8" className="tbl-empty">No audit records match your filters.</td></tr>
            ) : filtered.map((r, i) => (
              <tr key={`${r.date}_${r.slotId}_${i}`}>
                <td style={{ fontWeight: 600 }}>{r.date}</td>
                <td>{r.slotLabel}</td>
                <td>
                  <span className={`status-badge ${r.status}`}>
                    {r.status === 'submitted' ? 'Submitted' : r.status === 'missed' ? 'Missed' : 'Pending'}
                  </span>
                  {r.status === 'missed' && (
                    <div style={{ fontSize: 11, marginTop: 3, color: r.missApproved === true ? 'var(--green)' : r.missApproved === false ? 'var(--red)' : 'var(--amber)' }}>
                      {r.missApproved === true
                        ? 'Approved'
                        : r.missApproved === false
                          ? 'Rejected'
                          : r.missReason === 'Auto-detected missed deadline'
                            ? 'Auto-detected'
                            : 'Awaiting Approval'}
                      {r.missReason ? ` · ${r.missReason}` : ''}
                    </div>
                  )}
                </td>
                <td>{r.calls}</td>
                <td>{r.answered}</td>
                <td>{r.converted}</td>
                <td>{r.salesPoints}</td>
                <td style={{ color: 'var(--text-muted)' }}>{r.at}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
