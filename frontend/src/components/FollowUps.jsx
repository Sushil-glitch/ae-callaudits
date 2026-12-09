import { useState } from 'react'
import { Plus, CheckCircle, Trash2 } from 'lucide-react'
import { isValidPhone } from '../utils/helpers'

export default function FollowUps({ followups, onAdd, onComplete, onDelete }) {
  const [contact, setContact] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  function handleAdd(e) {
    e.preventDefault()
    if (!contact.trim()) {
      setError('Contact name is required.')
      return
    }
    if (phone.trim() && !isValidPhone(phone)) {
      setError('Enter a valid 10–15 digit mobile number.')
      return
    }
    setError('')
    onAdd(contact.trim(), notes.trim(), phone.trim())
    setContact('')
    setPhone('')
    setNotes('')
  }

  return (
    <div>
      <div className="tbl-wrap" style={{ marginBottom: 14 }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Contact</th>
              <th>Status</th>
              <th>Notes</th>
              <th>Time</th>
              <th style={{ width: 120 }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {followups.length === 0 ? (
              <tr>
                <td colSpan="5" className="tbl-empty">No follow-ups matching your filter.</td>
              </tr>
            ) : followups.map((f, i) => (
              <tr key={f.id || i}>
                <td>
                  <div style={{ fontWeight: 700 }}>{f.contact}</div>
                  {f.phone && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{f.phone}</div>}
                </td>
                <td>
                  <span className={`badge ${f.status === 'Completed' ? 'badge-done' : 'badge-pending'}`}>
                    {f.status}
                  </span>
                </td>
                <td style={{ color: 'var(--text-secondary)' }}>{f.notes || '—'}</td>
                <td style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>{f.at}</td>
                <td>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {f.status === 'Completed' ? (
                      <CheckCircle size={16} style={{ color: 'var(--green)' }} />
                    ) : (
                      <button className="btn btn-green btn-xs" onClick={() => onComplete(f.id || i)}>
                        Done
                      </button>
                    )}
                    {onDelete && (
                      <button className="btn btn-ghost btn-xs" onClick={() => onDelete(f.id)} title="Delete">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleAdd} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          placeholder="Contact name *"
          value={contact}
          onChange={e => setContact(e.target.value)}
          style={{ flex: 2, minWidth: 150 }}
        />
        <input
          placeholder="Phone (optional)"
          value={phone}
          onChange={e => setPhone(e.target.value)}
          style={{ flex: 1, minWidth: 130 }}
        />
        <input
          placeholder="Notes (optional)"
          value={notes}
          onChange={e => setNotes(e.target.value)}
          style={{ flex: 2, minWidth: 160 }}
        />
        <button type="submit" className="btn btn-primary btn-sm">
          <Plus size={14} /> Add Follow-up
        </button>
      </form>
      {error && <div className="field-error" style={{ marginTop: 8 }}>{error}</div>}
    </div>
  )
}
