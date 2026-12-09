import { useState } from 'react'
import { Cpu, Plus, Clock } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import Drawer from '../../components/Drawer'

export default function AdminAutomation() {
  const { user } = useAuth()
  const { getStore, toggleAutomation } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [step, setStep] = useState(1)
  const [customRules, setCustomRules] = useState([])
  const [draft, setDraft] = useState({ name: '', trigger: '10 mins before slot deadline', condition: 'Slot still pending', action: 'Send in-app reminder' })

  const allRules = [...store.automations, ...customRules]

  function handleSaveRule() {
    if (!draft.name.trim()) {
      addToast('Enter a rule name.', 'warning')
      return
    }
    setCustomRules(prev => [...prev, { id: `custom_${Date.now()}`, ...draft, enabled: true }])
    setDrawerOpen(false)
    setStep(1)
    setDraft({ name: '', trigger: '10 mins before slot deadline', condition: 'Slot still pending', action: 'Send in-app reminder' })
    addToast('Simulated automation rule added.', 'success')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Cpu size={24} /> Automation Center</div>
          <div className="page-subtitle">Simulated client-side workflow rules (no background cron server active)</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => { setStep(1); setDrawerOpen(true) }}>
          <Plus size={14} /> Create Rule
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
        {allRules.map(a => (
          <div key={a.id} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div className="metric-icon" style={{ background: a.enabled ? 'var(--primary-subtle)' : 'var(--surface-subtle)', color: a.enabled ? 'var(--primary)' : 'var(--text-muted)' }}>
                <Cpu size={18} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15 }}>{a.name}</strong>
                  <span className={`badge ${a.enabled ? 'badge-done' : 'badge-pending'}`}>{a.enabled ? 'Active (Simulated)' : 'Paused'}</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                  <strong>Trigger:</strong> {a.trigger} &rarr; <strong>Action:</strong> {a.action}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={12} /> Last simulated run: Today 11:05 AM
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={a.enabled}
              aria-label={`Toggle ${a.name}`}
              onClick={() => {
                if (a.id.startsWith('custom_')) {
                  setCustomRules(prev => prev.map(r => r.id === a.id ? { ...r, enabled: !r.enabled } : r))
                } else {
                  toggleAutomation(a.id, user.name)
                }
                addToast(`${a.name} ${a.enabled ? 'paused' : 'enabled'}.`, 'info')
              }}
              style={{
                width: 48,
                height: 26,
                borderRadius: 999,
                border: 'none',
                padding: 3,
                cursor: 'pointer',
                background: a.enabled ? 'var(--primary)' : 'var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: a.enabled ? 'flex-end' : 'flex-start',
                transition: 'background 0.18s ease',
              }}
            >
              <span style={{ width: 20, height: 20, borderRadius: '50%', background: '#fff', boxShadow: 'var(--shadow-1)' }} />
            </button>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-header"><div className="card-title">Recent Simulated Run History</div></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
            <span>Auto-Remind Pending Slots &middot; Triggered for 4:45 PM slot</span>
            <span className="badge badge-done">Simulated OK</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
            <span>Escalate Repeated Misses &middot; Checked 2 employees</span>
            <span className="badge badge-done">Simulated OK</span>
          </div>
        </div>
      </div>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Create Automation Rule"
        subtitle={`Step ${step} of 3: ${step === 1 ? 'Trigger' : step === 2 ? 'Condition' : 'Action'}`}
        footer={
          <>
            {step > 1 && <button className="btn btn-outline" onClick={() => setStep(s => s - 1)}>Back</button>}
            {step < 3 ? (
              <button className="btn btn-primary" onClick={() => setStep(s => s + 1)}>Next</button>
            ) : (
              <button className="btn btn-primary" onClick={handleSaveRule}>Save Rule</button>
            )}
          </>
        }
      >
        {step === 1 && (
          <>
            <div className="field-group">
              <label className="field-label">Rule Name</label>
              <input placeholder="e.g. Notify Manager on Low Pick Rate" value={draft.name} onChange={e => setDraft(p => ({ ...p, name: e.target.value }))} />
            </div>
            <div className="field-group">
              <label className="field-label">Trigger Event</label>
              <select value={draft.trigger} onChange={e => setDraft(p => ({ ...p, trigger: e.target.value }))}>
                <option>10 mins before slot deadline</option>
                <option>On slot submission</option>
                <option>8:00 PM Daily</option>
              </select>
            </div>
          </>
        )}
        {step === 2 && (
          <div className="field-group">
            <label className="field-label">Condition</label>
            <select value={draft.condition} onChange={e => setDraft(p => ({ ...p, condition: e.target.value }))}>
              <option>Slot still pending</option>
              <option>Pick rate below 65%</option>
              <option>2+ missed slots in a day</option>
            </select>
          </div>
        )}
        {step === 3 && (
          <div className="field-group">
            <label className="field-label">Simulated Action</label>
            <select value={draft.action} onChange={e => setDraft(p => ({ ...p, action: e.target.value }))}>
              <option>Send in-app reminder</option>
              <option>Flag employee for Manager review</option>
              <option>Generate simulated EOD digest</option>
            </select>
          </div>
        )}
      </Drawer>
    </div>
  )
}
