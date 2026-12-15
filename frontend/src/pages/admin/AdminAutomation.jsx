import { useState } from 'react'
import { Cpu, Plus, Clock, RefreshCw } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { apiFetch } from '../../services/api'
import Drawer from '../../components/Drawer'

export default function AdminAutomation() {
  const { user } = useAuth()
  const { getStore, toggleAutomation, resyncWorkbook } = useData()
  const { addToast } = useToast()
  const store = getStore()
  const wbConn = store.workbook?.connection
  const wbOutbox = store.workbook?.outbox || []
  const wbSnap = store.workbook?.snapshot
  const [wbRemote, setWbRemote] = useState(wbSnap ? {
    date: wbSnap.syncDate,
    usersCount: wbSnap.counts?.usersCount ?? 0,
    teamsCount: wbSnap.counts?.teamsCount ?? 0,
    workbooksCount: wbSnap.counts?.workbooksCount ?? 0,
    reportsCount: wbSnap.counts?.reportsSubmitted ?? 0,
    salepoint: wbSnap.salepoint,
  } : null)
  const [wbLoading, setWbLoading] = useState(false)

  async function handleFetchWorkbook() {
    setWbLoading(true)
    try {
      const data = await apiFetch('/workbook/remote')
      setWbRemote(data)
      addToast('Fetched live WorkBook summary.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to fetch WorkBook data.', 'error')
    } finally {
      setWbLoading(false)
    }
  }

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
          <div className="page-subtitle">Automated background scheduler rules persisted in Neon PostgreSQL</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => { setStep(1); setDrawerOpen(true) }}>
          <Plus size={14} /> Create Rule
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
        {allRules.length === 0 ? (
          <div className="empty-state big">
            <Cpu size={36} />
            <h3>No Automation Rules</h3>
            <p>Create a simulated workflow rule to get started.</p>
          </div>
        ) : allRules.map(a => (
          <div key={a.id} className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <div className="metric-icon" style={{ background: a.enabled ? 'var(--primary-subtle)' : 'var(--surface-subtle)', color: a.enabled ? 'var(--primary)' : 'var(--text-muted)' }}>
                <Cpu size={18} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15 }}>{a.name}</strong>
                  <span className={`badge ${a.enabled ? 'badge-done' : 'badge-pending'}`}>{a.enabled ? (a.id.startsWith('custom_') ? 'Active (Local Preview)' : 'Active') : 'Paused'}</span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 3 }}>
                  <strong>Trigger:</strong> {a.trigger} &rarr; <strong>Action:</strong> {a.action}
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={a.enabled}
              aria-label={`Toggle ${a.name}`}
              onClick={async () => {
                try {
                  if (a.id.startsWith('custom_')) {
                    setCustomRules(prev => prev.map(r => r.id === a.id ? { ...r, enabled: !r.enabled } : r))
                  } else {
                    await toggleAutomation(a.id, user.name)
                  }
                  addToast(`${a.name} ${a.enabled ? 'paused' : 'enabled'}.`, 'info')
                } catch (err) {
                  addToast(err.message || 'Failed to update automation rule.', 'error')
                }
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

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div className="card-title">Company Workbook Integration ({wbConn?.provider || 'mock'})</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className={`badge ${wbConn?.healthStatus === 'healthy' ? 'badge-done' : 'badge-warning'}`}>
              {wbConn?.healthStatus || 'healthy'}
            </span>
            <button className="btn btn-outline btn-xs" onClick={handleFetchWorkbook} disabled={wbLoading}>
              <RefreshCw size={12} /> {wbLoading ? 'Fetching...' : 'Live WorkBook Sync'}
            </button>
            <button className="btn btn-outline btn-xs" onClick={async () => {
              try {
                const r = await resyncWorkbook()
                addToast(`Workbook resync processed ${r?.processed || 0} record(s).`, 'success')
              } catch (err) {
                addToast(err.message || 'Workbook resync failed.', 'error')
              }
            }}>
              Resync Outbox
            </button>
          </div>
        </div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', gap: 20, flexWrap: 'wrap' }}>
          <span>Outbox Pending: <strong className="tabular">{wbOutbox.filter(o => o.status === 'PENDING').length}</strong></span>
          <span>Synced: <strong className="tabular">{wbOutbox.filter(o => o.status === 'SYNCED').length}</strong></span>
          <span>Failed: <strong className="tabular">{wbOutbox.filter(o => o.status === 'FAILED').length}</strong></span>
          <span>Last Sync: <strong>{wbConn?.lastSyncedAt ? new Date(wbConn.lastSyncedAt).toLocaleString('en-IN') : 'Never'}</strong></span>
        </div>
        {wbRemote && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-light)', fontSize: 13, display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <span>WorkBook Users: <strong className="tabular">{wbRemote.usersCount}</strong></span>
            <span>WorkBook Teams: <strong className="tabular">{wbRemote.teamsCount}</strong></span>
            <span>WorkBooks: <strong className="tabular">{wbRemote.workbooksCount}</strong></span>
            <span>Daily Reports ({wbRemote.date}): <strong className="tabular">{wbRemote.reportsCount ?? 0}</strong></span>
            {wbRemote.salepoint?.totals && (
              <span>Salepoint Calls: <strong className="tabular">{wbRemote.salepoint.totals.totalCalls ?? 0}</strong></span>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header"><div className="card-title">Recent Simulated Run History</div></div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          No simulated runs recorded yet.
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
