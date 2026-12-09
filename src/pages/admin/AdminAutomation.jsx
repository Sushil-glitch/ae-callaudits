import { Cpu } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'

export default function AdminAutomation() {
  const { user } = useAuth()
  const { getStore, toggleAutomation } = useData()
  const { addToast } = useToast()
  const store = getStore()

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Cpu size={24} /> Automation Configuration</div>
          <div className="page-subtitle">Simulated client-side workflow triggers (no background cron server active)</div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {store.automations.map(a => (
          <div key={a.id} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 15.5 }}>{a.name}</strong>
                <span className={`badge ${a.enabled ? 'badge-done' : 'badge-pending'}`}>{a.enabled ? 'Enabled (Simulated)' : 'Disabled'}</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                <strong>Trigger:</strong> {a.trigger} &rarr; <strong>Action:</strong> {a.action}
              </div>
            </div>
            <button
              className={`btn btn-sm ${a.enabled ? 'btn-outline' : 'btn-primary'}`}
              onClick={() => { toggleAutomation(a.id, user.name); addToast(`${a.name} ${a.enabled ? 'disabled' : 'enabled'}.`, 'info') }}
            >
              {a.enabled ? 'Disable' : 'Enable'}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
