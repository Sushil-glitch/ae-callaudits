import { useState } from 'react'
import { Sliders, Save } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'

export default function AdminConfig() {
  const { user } = useAuth()
  const { getStore, updateConfig } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const [companyName, setCompanyName] = useState(store.config.companyName)
  const [dailyCallTarget, setDailyCallTarget] = useState(store.config.dailyCallTarget)
  const [minPickRate, setMinPickRate] = useState(store.config.minPickRate)
  const [minConversionRate, setMinConversionRate] = useState(store.config.minConversionRate)
  const [graceMinutes, setGraceMinutes] = useState(store.config.graceMinutes)
  const [slots, setSlots] = useState(store.config.slots)

  function handleSlotChange(idx, field, val) {
    setSlots(prev => prev.map((s, i) => i === idx ? { ...s, [field]: val } : s))
  }

  function handleSave(e) {
    e.preventDefault()
    updateConfig({
      companyName: companyName.trim() || 'AuditFlow Corp',
      dailyCallTarget: Number(dailyCallTarget) || 160,
      minPickRate: Number(minPickRate) || 65,
      minConversionRate: Number(minConversionRate) || 25,
      graceMinutes: Number(graceMinutes) || 15,
      slots,
    }, user.name)
    addToast('KPI & timing configuration saved across all dashboards.', 'success')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Sliders size={24} /> Audit Timing &amp; KPI Configuration</div>
          <div className="page-subtitle">Changes apply immediately across Employee and Manager views</div>
        </div>
      </div>

      <form onSubmit={handleSave} className="card">
        <div className="form-grid-3">
          <div className="field-group">
            <label className="field-label">Organization Name</label>
            <input value={companyName} onChange={e => setCompanyName(e.target.value)} />
          </div>
          <div className="field-group">
            <label className="field-label">Daily Org Call Target</label>
            <input type="number" min="10" value={dailyCallTarget} onChange={e => setDailyCallTarget(e.target.value)} />
          </div>
          <div className="field-group">
            <label className="field-label">Slot Grace Window (mins)</label>
            <input type="number" min="0" value={graceMinutes} onChange={e => setGraceMinutes(e.target.value)} />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="field-group">
            <label className="field-label">Minimum Pick Rate Benchmark (%)</label>
            <input type="number" min="1" max="100" value={minPickRate} onChange={e => setMinPickRate(e.target.value)} />
          </div>
          <div className="field-group">
            <label className="field-label">Minimum Conversion Benchmark (%)</label>
            <input type="number" min="1" max="100" value={minConversionRate} onChange={e => setMinConversionRate(e.target.value)} />
          </div>
        </div>

        <div className="section-head" style={{ marginTop: 12 }}><div className="section-title">Daily Audit Time Slots</div></div>
        <div className="form-grid-2" style={{ marginBottom: 16 }}>
          {slots.map((s, idx) => (
            <div key={s.id} style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', marginBottom: 8 }}>Slot {s.id.toUpperCase()}</div>
              <div className="form-grid-2">
                <div className="field-group" style={{ marginBottom: 0 }}>
                  <label className="field-label">Label</label>
                  <input value={s.label} onChange={e => handleSlotChange(idx, 'label', e.target.value)} />
                </div>
                <div className="field-group" style={{ marginBottom: 0 }}>
                  <label className="field-label">Deadline</label>
                  <input value={s.deadline} onChange={e => handleSlotChange(idx, 'deadline', e.target.value)} />
                </div>
              </div>
            </div>
          ))}
        </div>

        <button type="submit" className="btn btn-primary"><Save size={15} /> Save Configuration</button>
      </form>
    </div>
  )
}
