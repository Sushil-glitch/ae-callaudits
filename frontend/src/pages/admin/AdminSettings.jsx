import { RotateCcw } from 'lucide-react'
import ProfileView from '../../components/shared/ProfileView'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'

export default function AdminSettings() {
  const { resetAllDemoData } = useData()
  const { addToast } = useToast()

  function handleReset() {
    resetAllDemoData()
    addToast('Demo workspace data reset to initial seed state.', 'info')
  }

  return (
    <div>
      <ProfileView />
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-header"><div className="card-title">Demo Workspace Controls</div></div>
        <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 14 }}>
          Reset all localStorage mock data (audits, follow-ups, escalations, tasks, and config) back to the default presentation seed state.
        </p>
        <button className="btn btn-red btn-sm" onClick={handleReset}>
          <RotateCcw size={14} /> Reset Demo Data
        </button>
      </div>
    </div>
  )
}
