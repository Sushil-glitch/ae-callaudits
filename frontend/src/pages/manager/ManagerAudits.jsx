import { useState, useMemo } from 'react'
import { ClipboardList, Check, X, Search, Clock, Phone, ChevronRight, Zap, ArrowUp } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { getDateOffset } from '../../services/mockStore'
import FilterSelect from '../../components/FilterSelect'

export default function ManagerAudits() {
  const { user } = useAuth()
  const { getStore, getTeamSummary, reviewCorrection, triggerAlert, escalateEmployee } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const [dateFilter, setDateFilter] = useState(getDateOffset(0))
  const [teamFilter, setTeamFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedEmpId, setSelectedEmpId] = useState(null)

  const summaries = useMemo(() => getTeamSummary(dateFilter), [getTeamSummary, dateFilter])

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase()
    return summaries.filter(emp => {
      if (teamFilter !== 'ALL' && !(emp.teams || []).some(t => t.id === teamFilter)) return false
      if (q) {
        const teamStr = (emp.teams || []).map(t => t.name.toLowerCase()).join(' ')
        if (!emp.name.toLowerCase().includes(q) && !(emp.email || '').toLowerCase().includes(q) && !teamStr.includes(q)) return false
      }
      if (statusFilter !== 'all') {
        const hasMatch = store.config.slots.some(slot => {
          const sd = emp.data?.slots?.[slot.id] || { status: 'pending' }
          return sd.status === statusFilter
        })
        if (!hasMatch) return false
      }
      return true
    })
  }, [summaries, teamFilter, search, statusFilter, store.config.slots])

  const selectedEmp = useMemo(
    () => summaries.find(s => s.userId === selectedEmpId) || null,
    [summaries, selectedEmpId]
  )

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><ClipboardList size={24} /> Audit Monitoring &amp; Review</div>
          <div className="page-subtitle">Click any employee card to inspect all 4 audit slots and live call progress</div>
        </div>
      </div>

      <div className="filter-bar">
        <input type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} aria-label="Audit date" />
        <FilterSelect
          ariaLabel="Filter by team"
          value={teamFilter}
          onChange={setTeamFilter}
          options={[
            { value: 'ALL', label: `All Teams (${store.teams.length})` },
            ...store.teams.map(t => ({ value: t.id, label: t.name })),
          ]}
        />
        <div className="input-wrap" style={{ flex: 1, minWidth: 200 }}>
          <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            placeholder="Search employee or team..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 34, width: '100%' }}
          />
        </div>
        <FilterSelect
          ariaLabel="Filter by slot status"
          value={statusFilter}
          onChange={setStatusFilter}
          minWidth={145}
          options={[
            { value: 'all', label: 'All Statuses' },
            { value: 'submitted', label: 'Submitted' },
            { value: 'missed', label: 'Missed' },
            { value: 'pending', label: 'Pending' },
          ]}
        />
      </div>

      {filteredCards.length === 0 ? (
        <div className="empty-state big" style={{ marginBottom: 28 }}>
          <ClipboardList size={36} />
          <h3>No Employees Match</h3>
          <p>Try adjusting the team, date, or status filter.</p>
        </div>
      ) : (
        <div className="team-cards" style={{ marginBottom: 28 }}>
          {filteredCards.map(emp => {
            const pct = emp.totalSlots ? Math.round((emp.done / emp.totalSlots) * 100) : 0
            const barColor = pct >= 75 ? 'var(--green)' : pct >= 50 ? 'var(--amber)' : 'var(--red)'
            return (
              <div
                key={emp.userId}
                role="button"
                tabIndex={0}
                className="ecard"
                onClick={() => setSelectedEmpId(emp.userId)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedEmpId(emp.userId) } }}
                style={{ cursor: 'pointer' }}
              >
                <div className="ecard-top">
                  <div className="ecard-user">
                    <div className="ecard-av" style={{ background: emp.avatarColor || '#2563EB' }}>{emp.name[0]}</div>
                    <div>
                      <div className="ecard-name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {emp.name} <ChevronRight size={14} color="var(--text-muted)" />
                      </div>
                      <div className="ecard-sub">
                        {(emp.teams || []).map(t => t.name).join(', ') || 'Call Auditor'}
                      </div>
                    </div>
                  </div>
                  <div className="ecard-stat">
                    <div className="big tabular">{emp.calls}</div>
                    <div className="small">{emp.fromSalepoint ? 'salepoint' : 'total calls'}</div>
                  </div>
                </div>

                <div className="ecard-body">
                  <div className="ecard-metrics">
                    <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--green)' }}>{emp.answered}</div><div className="ml">Answered</div></div>
                    <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--primary)' }}>{emp.converted}</div><div className="ml">Converted</div></div>
                    <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--red)' }}>{emp.slotsMissed}</div><div className="ml">Missed</div></div>
                    <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--purple)' }}>{emp.done}/{emp.totalSlots}</div><div className="ml">Slots</div></div>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {store.config.slots.map(slot => {
                      const sd = emp.data?.slots?.[slot.id] || { status: 'pending' }
                      return (
                        <span key={slot.id} className={`status-badge ${sd.status}`} style={{ fontSize: 11, padding: '2px 7px' }}>
                          {slot.label.replace(' ', '')}
                        </span>
                      )
                    })}
                  </div>

                  <div className="progress-info">
                    <span>Slots completed</span>
                    <span className="tabular" style={{ fontWeight: 700 }}>{emp.done}/{emp.totalSlots} ({pct}%)</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-bar" style={{ width: `${pct}%`, background: barColor }} />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {selectedEmp && (
        <div className="modal-bg" onClick={() => setSelectedEmpId(null)}>
          <div className="modal" style={{ maxWidth: 660, width: '94vw' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="avatar" style={{ background: selectedEmp.avatarColor || '#2563EB', width: 42, height: 42, fontSize: 16 }}>
                  {selectedEmp.name[0]}
                </div>
                <div>
                  <h3 style={{ margin: 0 }}>{selectedEmp.name}</h3>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {(selectedEmp.teams || []).map(t => t.name).join(', ') || 'No team'} &middot; {dateFilter}
                  </div>
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedEmpId(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className="ecard-metrics" style={{ marginBottom: 16 }}>
              <div className="ecard-m"><div className="mv tabular">{selectedEmp.calls}</div><div className="ml">Calls</div></div>
              <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--green)' }}>{selectedEmp.answered}</div><div className="ml">Answered</div></div>
              <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--primary)' }}>{selectedEmp.converted}</div><div className="ml">Converted</div></div>
              <div className="ecard-m"><div className="mv tabular" style={{ color: 'var(--purple)' }}>{selectedEmp.done}/{selectedEmp.totalSlots}</div><div className="ml">Slots Done</div></div>
            </div>

            {selectedEmp.salepoint && (
              <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>
                  <Phone size={14} color="var(--primary)" /> WorkBook Salepoint Live Progress
                </div>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12.5 }} className="tabular">
                  <span>11:00: <strong>{selectedEmp.salepoint.intervals?.slot1100 ?? 0}</strong></span>
                  <span>12:40: <strong>{selectedEmp.salepoint.intervals?.slot1240 ?? 0}</strong></span>
                  <span>16:40: <strong>{selectedEmp.salepoint.intervals?.slot1640 ?? 0}</strong></span>
                  <span>19:00: <strong>{selectedEmp.salepoint.intervals?.slot1900 ?? 0}</strong></span>
                  <span>Positive: <strong>{selectedEmp.salepoint.positiveCount ?? 0}</strong></span>
                  <span>Answer %: <strong>{selectedEmp.salepoint.answerRate ?? 0}%</strong></span>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 320, overflowY: 'auto' }}>
              {store.config.slots.map(slot => {
                const sd = selectedEmp.data?.slots?.[slot.id] || { status: 'pending', data: {} }
                return (
                  <div key={slot.id} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13.5 }}>
                        <Clock size={14} color="var(--text-muted)" /> {slot.label}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {sd.at && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{sd.at}</span>}
                        <span className={`status-badge ${sd.status}`}>{sd.status}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--text-secondary)' }} className="tabular">
                      <span>Calls: <strong style={{ color: 'var(--text)' }}>{sd.data?.totalCalls || 0}</strong></span>
                      <span>Answered: <strong style={{ color: 'var(--green)' }}>{sd.data?.answered || 0}</strong></span>
                      <span>Converted: <strong style={{ color: 'var(--primary)' }}>{sd.data?.converted || 0}</strong></span>
                      <span>Sales Pts: <strong style={{ color: 'var(--purple)' }}>{sd.data?.salesPoints || 0}</strong></span>
                    </div>
                    {sd.missReason && (
                      <div style={{ marginTop: 6, fontSize: 12, color: 'var(--error)' }}>
                        Miss reason: {sd.missReason}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="modal-foot" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={async () => {
                    try {
                      await triggerAlert(selectedEmp.userId, user.name)
                      addToast(`Reminder notification sent to ${selectedEmp.name}.`, 'info')
                    } catch (err) {
                      addToast(err.message || 'Failed to send reminder.', 'error')
                    }
                  }}
                >
                  <Zap size={14} /> Trigger Alert
                </button>
                <button
                  type="button"
                  className="btn btn-red btn-sm"
                  onClick={async () => {
                    try {
                      await escalateEmployee(selectedEmp.userId, user.name, `Escalated from Audit Monitoring (${dateFilter})`)
                      addToast(`Escalation submitted to Super Admin for ${selectedEmp.name}.`, 'info')
                    } catch (err) {
                      addToast(err.message || 'Failed to escalate.', 'error')
                    }
                  }}
                >
                  <ArrowUp size={14} /> Escalate
                </button>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedEmpId(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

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
              const empLabel = c.empName || emp?.name || c.userId
              const statusText = c.statusLabel || (c.status === 'APPROVED' ? 'Approved' : c.status === 'REJECTED' ? 'Rejected' : c.status === 'PENDING' ? 'Pending' : c.status)
              const isPending = statusText === 'Pending'
              return (
                <tr key={c.id}>
                  <td><strong>{empLabel}</strong></td>
                  <td>{c.date} &middot; {c.slotLabel || (c.slotId ? String(c.slotId).toUpperCase() : '—')}</td>
                  <td style={{ fontWeight: 700 }}>{c.proposedCalls}</td>
                  <td>{c.reason}</td>
                  <td><span className={`badge ${statusText === 'Approved' ? 'badge-done' : statusText === 'Rejected' ? 'badge-missed' : 'badge-warning'}`}>{statusText}</span></td>
                  <td>
                    {isPending ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-green btn-xs" onClick={async () => {
                          try {
                            await reviewCorrection(c.id, true, user.name)
                            addToast('Correction approved.', 'success')
                          } catch (err) {
                            addToast(err.message || 'Failed to approve correction.', 'error')
                          }
                        }}>
                          <Check size={13} /> Approve
                        </button>
                        <button className="btn btn-red btn-xs" onClick={async () => {
                          try {
                            await reviewCorrection(c.id, false, user.name)
                            addToast('Correction rejected.', 'info')
                          } catch (err) {
                            addToast(err.message || 'Failed to reject correction.', 'error')
                          }
                        }}>
                          <X size={13} /> Reject
                        </button>
                      </div>
                    ) : <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Reviewed</span>}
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
