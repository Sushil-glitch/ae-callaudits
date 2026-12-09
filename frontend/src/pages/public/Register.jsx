import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserPlus, ArrowLeft, CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'

function getPasswordStrength(pw) {
  let score = 0
  if (pw.length >= 6) score++
  if (pw.length >= 10) score++
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  return score
}

export default function Register() {
  const [step, setStep] = useState(1)
  const [inviteCode, setInviteCode] = useState('')
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)

  const { registerWithInvite } = useAuth()
  const { getStore } = useData()
  const { addToast } = useToast()
  const navigate = useNavigate()

  const store = getStore()
  const matchedInvite = store.invites.find(
    i => i.code.toUpperCase() === inviteCode.trim().toUpperCase() && !i.used
  )
  const matchedTeam = matchedInvite ? store.teams.find(t => t.id === matchedInvite.teamId) : null
  const strength = getPasswordStrength(password)
  const strengthClass = strength <= 1 ? 'weak' : strength === 2 ? 'fair' : strength === 3 ? 'good' : 'strong'

  function handleNextStep(e) {
    e.preventDefault()
    if (!matchedInvite) {
      addToast('Enter a valid unused invitation code to continue.', 'warning')
      return
    }
    if (!email) setEmail(matchedInvite.email || '')
    setStep(2)
  }

  function handleSubmit(e) {
    e.preventDefault()
    if (!name.trim() || !username.trim() || !password) {
      addToast('All required fields must be filled.', 'warning')
      return
    }
    const res = registerWithInvite({ inviteCode, name, username, email, password })
    if (res.success) {
      addToast(`Account created for ${res.user.name} (${res.user.role}).`, 'success')
      navigate(res.user.role === 'manager' ? '/manager' : '/employee')
    } else {
      addToast(res.error || 'Registration failed.', 'error')
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-box" style={{ maxWidth: 480 }}>
        <div style={{ marginBottom: 14 }}>
          <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
            <ArrowLeft size={14} /> Back to Sign In
          </Link>
        </div>

        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <div className="brand-mark" style={{ width: 46, height: 46, margin: '0 auto 12px', borderRadius: 12 }}>
            <UserPlus size={20} />
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Invitation Sign Up</h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            Step {step} of 2 &mdash; {step === 1 ? 'Verify Invitation' : 'Account Details'}
          </p>
        </div>

        {/* 2-Step Progress Stepper */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 20 }}>
          <div style={{ height: 4, borderRadius: 2, background: 'var(--primary)' }} />
          <div style={{ height: 4, borderRadius: 2, background: step === 2 ? 'var(--primary)' : 'var(--border)' }} />
        </div>

        {step === 1 ? (
          <form onSubmit={handleNextStep}>
            <div className="field-group">
              <label className="field-label" htmlFor="invite-code">Invitation Code</label>
              <input
                id="invite-code"
                placeholder="e.g. INV-EMP-2026"
                value={inviteCode}
                onChange={e => setInviteCode(e.target.value.toUpperCase())}
              />
              <span className="field-hint">Ask your Super Admin to generate an invitation code under Users &amp; Teams.</span>
            </div>

            {matchedInvite && (
              <div style={{ padding: 14, borderRadius: 10, background: 'var(--success-bg)', border: '1px solid var(--success-border)', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--success)', fontWeight: 700, fontSize: 13 }}>
                  <CheckCircle2 size={16} /> Valid Invitation Verified
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                  Organization: <strong>{store.config.companyName}</strong><br />
                  Assigned Role: <strong style={{ textTransform: 'capitalize' }}>{matchedInvite.role}</strong> &middot; Team: <strong>{matchedTeam?.name || 'Default'}</strong>
                </div>
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-block" disabled={!matchedInvite}>
              Continue to Details
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="field-group">
              <label className="field-label">Full Name</label>
              <input placeholder="Jane Doe" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label">Username</label>
                <input placeholder="janedoe" value={username} onChange={e => setUsername(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">Email</label>
                <input type="email" placeholder="jane@auditflow.io" value={email} onChange={e => setEmail(e.target.value)} />
              </div>
            </div>
            <div className="field-group">
              <label className="field-label">Password (min 6 chars)</label>
              <div className="input-wrap">
                <input
                  type={showPass ? 'text' : 'password'}
                  placeholder="Create password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button type="button" className="input-suffix-btn" onClick={() => setShowPass(s => !s)} aria-label="Toggle password">
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div className="strength-meter" aria-label="Password strength">
                {[1, 2, 3, 4].map(n => (
                  <div key={n} className={`strength-seg ${strength >= n ? strengthClass : ''}`} />
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn-outline" onClick={() => setStep(1)}>Back</button>
              <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>Create Account</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
