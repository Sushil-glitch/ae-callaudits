import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Phone, User, Users, Shield, ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

const roles = [
  { key: 'employee', label: 'Employee', username: 'sushil', pass: 'emp123', Icon: User, bg: 'var(--primary-subtle)', fg: 'var(--primary)' },
  { key: 'manager', label: 'Manager', username: 'tejas', pass: 'manager123', Icon: Users, bg: 'var(--purple-subtle)', fg: 'var(--purple)' },
  { key: 'admin', label: 'Super Admin', username: 'admin', pass: 'admin123', Icon: Shield, bg: 'var(--info-bg)', fg: 'var(--info)' },
]

export default function Login() {
  const [selectedRole, setSelectedRole] = useState(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [shake, setShake] = useState(false)

  const { login } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()

  function triggerShake() {
    setShake(true)
    setTimeout(() => setShake(false), 380)
  }

  function handleLogin(e) {
    e.preventDefault()
    if (!username.trim() || !password) {
      triggerShake()
      addToast('Please enter both username and password.', 'warning')
      return
    }
    setLoading(true)
    setTimeout(() => {
      const result = login(username, password)
      setLoading(false)
      if (result.success) {
        addToast(`Welcome back, ${result.user.name}!`, 'success')
        if (result.user.role === 'employee') navigate('/employee')
        else if (result.user.role === 'manager') navigate('/manager')
        else navigate('/admin')
      } else {
        triggerShake()
        addToast(result.error || 'Invalid credentials.', 'error')
      }
    }, 180)
  }

  function handleSimulatedSso() {
    const result = login('sushil', 'emp123')
    if (result.success) {
      addToast('Signed in via simulated Enterprise SSO (Employee: Sushil).', 'info')
      navigate('/employee')
    }
  }

  function quickLogin(roleObj) {
    setSelectedRole(roleObj.key)
    setUsername(roleObj.username)
    setPassword(roleObj.pass)
  }

  return (
    <div className="auth-split">
      <div className="auth-brand-panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: 20 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Phone size={19} />
          </div>
          <span>AuditFlow</span>
        </div>

        <div style={{ maxWidth: 420 }}>
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.85, marginBottom: 12 }}>
            Enterprise Call Audit Suite
          </div>
          <h2 style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.18, marginBottom: 16 }}>
            Structured daily audits, zero spreadsheet chaos.
          </h2>
          <p style={{ fontSize: 15, opacity: 0.9, lineHeight: 1.6 }}>
            &ldquo;Moving our 4 daily call slots and manager approvals into AuditFlow cut EOD reporting time by 60%.&rdquo;
          </p>
          <div style={{ marginTop: 14, fontSize: 13, fontWeight: 700, opacity: 0.85 }}>
            &mdash; Tejas, Audit Operations Lead
          </div>
        </div>

        <div style={{ display: 'flex', gap: 24, fontSize: 13, opacity: 0.85 }}>
          <div><strong className="tabular" style={{ fontSize: 20, display: 'block' }}>94%</strong>On-time slot SLA</div>
          <div><strong className="tabular" style={{ fontSize: 20, display: 'block' }}>4 Slots</strong>Structured daily KPIs</div>
          <div><strong className="tabular" style={{ fontSize: 20, display: 'block' }}>RBAC</strong>Role-isolated views</div>
        </div>
      </div>

      <div className="auth-form-panel">
        <div className={`auth-box ${shake ? 'shake' : ''}`} style={{ border: '1px solid var(--border)' }}>
          <div style={{ marginBottom: 14 }}>
            <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
              <ArrowLeft size={14} /> Back to Home
            </Link>
          </div>

          <h1 style={{ fontSize: 24, fontWeight: 800 }}>Sign in</h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 4, marginBottom: 20 }}>
            Simulated Enterprise Authentication
          </p>

          <form onSubmit={handleLogin}>
            <div className="field-group">
              <span className="field-label">Quick Demo Fill</span>
              <div className="roles-grid">
                {roles.map(r => (
                  <button
                    type="button"
                    key={r.key}
                    className={`role-card ${selectedRole === r.key ? 'selected' : ''}`}
                    onClick={() => quickLogin(r)}
                  >
                    <div className="role-icon" style={{ background: r.bg, color: r.fg }}>
                      <r.Icon size={17} />
                    </div>
                    <div className="role-label">{r.label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="login-username">Username or Email</label>
              <input
                id="login-username"
                type="text"
                placeholder="e.g. sushil, tejas, admin"
                value={username}
                onChange={e => setUsername(e.target.value)}
              />
            </div>

            <div className="field-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="field-label" htmlFor="login-password">Password</label>
                <Link to="/forgot-password" style={{ fontSize: 12, fontWeight: 600, color: 'var(--primary)' }}>
                  Forgot password?
                </Link>
              </div>
              <div className="input-wrap">
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  placeholder="Enter password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="input-suffix-btn"
                  onClick={() => setShowPass(s => !s)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? <><span className="spinner" /> Signing in...</> : 'Sign In'}
            </button>

            <button type="button" className="btn btn-outline btn-block" style={{ marginTop: 10 }} onClick={handleSimulatedSso}>
              <KeyRound size={15} /> Continue with Enterprise SSO (Simulated)
            </button>
          </form>

          <div style={{ textAlign: 'center', marginTop: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
            Have an invitation code?{' '}
            <Link to="/register" style={{ color: 'var(--primary)', fontWeight: 700 }}>
              Register here
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
