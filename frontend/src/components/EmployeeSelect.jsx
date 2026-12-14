import { useState, useRef, useEffect, useMemo } from 'react'
import { ChevronDown, Search, Check } from 'lucide-react'

export default function EmployeeSelect({ employees = [], value, onChange, placeholder = 'Select employee...' }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapRef = useRef(null)

  const selected = useMemo(
    () => employees.find(e => e.id === value) || employees[0] || null,
    [employees, value]
  )

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return employees
    return employees.filter(e => {
      const teams = (e.teams || []).map(t => t.name.toLowerCase()).join(' ')
      return (
        (e.name || '').toLowerCase().includes(q) ||
        (e.email || '').toLowerCase().includes(q) ||
        teams.includes(q)
      )
    })
  }, [employees, query])

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 12px',
          borderRadius: 'var(--radius-sm, 8px)',
          border: '1px solid var(--border)',
          background: 'var(--surface)',
          color: 'var(--text)',
          fontFamily: 'inherit',
          fontSize: 13.5,
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        {selected ? (
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, overflow: 'hidden' }}>
            <span className="avatar-sm" style={{ background: selected.avatarColor || '#2563EB', flexShrink: 0 }}>
              {selected.name?.[0] || '?'}
            </span>
            <span style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {selected.name}
            </span>
            {(selected.teams || []).length > 0 && (
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                ({selected.teams.map(t => t.name).join(', ')})
              </span>
            )}
          </span>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>{placeholder}</span>
        )}
        <ChevronDown size={15} color="var(--text-muted)" style={{ flexShrink: 0 }} />
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            right: 0,
            zIndex: 40,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            boxShadow: 'var(--shadow-2, 0 12px 28px rgba(15, 23, 42, 0.14))',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: 8, borderBottom: '1px solid var(--border-light)', position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 18, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              autoFocus
              placeholder="Search name, team, or email..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              style={{ paddingLeft: 30, fontSize: 13 }}
            />
          </div>
          <div style={{ maxHeight: 240, overflowY: 'auto', padding: 4 }}>
            {filtered.length === 0 ? (
              <div style={{ padding: '14px 12px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
                No matching employees
              </div>
            ) : (
              filtered.map(emp => {
                const isSelected = emp.id === selected?.id
                return (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => {
                      onChange(emp.id)
                      setOpen(false)
                      setQuery('')
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 7,
                      border: 'none',
                      background: isSelected ? 'var(--primary-subtle)' : 'transparent',
                      color: 'var(--text)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontFamily: 'inherit',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <div className="avatar-sm" style={{ background: emp.avatarColor || '#2563EB', flexShrink: 0 }}>
                        {emp.name?.[0] || '?'}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {emp.name}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {(emp.teams || []).map(t => t.name).join(', ') || 'No team'}{emp.email ? ` · ${emp.email}` : ''}
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check size={14} color="var(--primary)" style={{ flexShrink: 0 }} />}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
