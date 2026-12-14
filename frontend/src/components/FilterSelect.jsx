import { useState, useRef, useEffect, useMemo } from 'react'
import { ChevronDown, Check } from 'lucide-react'

export default function FilterSelect({ options = [], value, onChange, ariaLabel, minWidth = 155 }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  const selected = useMemo(
    () => options.find(o => o.value === value) || options[0] || null,
    [options, value]
  )

  useEffect(() => {
    function handleOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  return (
    <div ref={wrapRef} style={{ position: 'relative', minWidth }}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '8px 12px',
          borderRadius: 'var(--radius-sm, 8px)',
          border: `1px solid ${open ? 'var(--primary)' : 'var(--border)'}`,
          boxShadow: open ? '0 0 0 3px var(--primary-subtle)' : 'none',
          background: 'var(--surface)',
          color: 'var(--text)',
          fontFamily: 'inherit',
          fontSize: 13.5,
          fontWeight: 500,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          transition: 'border-color 0.15s, box-shadow 0.15s',
        }}
      >
        <span>{selected?.label || ''}</span>
        <ChevronDown
          size={15}
          color="var(--text-muted)"
          style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}
        />
      </button>

      {open && (
        <div
          role="listbox"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            minWidth: '100%',
            width: 'max-content',
            maxWidth: 260,
            zIndex: 50,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            boxShadow: 'var(--shadow-2, 0 12px 28px rgba(15, 23, 42, 0.14))',
            padding: 4,
            maxHeight: 260,
            overflowY: 'auto',
          }}
        >
          {options.map(opt => {
            const isSelected = opt.value === selected?.value
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value)
                  setOpen(false)
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 7,
                  border: 'none',
                  background: isSelected ? 'var(--primary-subtle)' : 'transparent',
                  color: isSelected ? 'var(--primary)' : 'var(--text)',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  fontWeight: isSelected ? 600 : 500,
                  cursor: 'pointer',
                  textAlign: 'left',
                  whiteSpace: 'nowrap',
                }}
              >
                <span>{opt.label}</span>
                {isSelected && <Check size={14} color="var(--primary)" style={{ flexShrink: 0 }} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
