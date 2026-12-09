import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Phone, User, Users, Shield, ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

const roles = [
  { key: 'employee', label: 'Employee', username: 'sushil', pass: 'emp123', Icon: User, bg: '#EFF6FF', fg: '#2563EB' },
  { key: 'manager', label: 'Manager', username: 'tejas', pass: 'manager123', Icon: Users, bg: '#F5F3FF', fg: '#7C3AED' },
  { key: 'admin', label: 'Super Admin', username: 'admin', pass: 'admin123', Icon: Shield, bg: '#ECFEFF', fg: '#0891B2' },
]

export default function Login() {
  const [selectedRole, setSelectedRole] = useState(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()

  function handleLogin(e) {
    e.preventDefault()
    if (!username.trim() || !password) {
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
        addToast(result.error || 'Invalid credentials.', 'error')
      }
    }, 180)
  }

  function quickLogin(roleObj) {
    setSelectedRole(roleObj.key)
    setUsername(roleObj.username)
    setPassword(roleObj.pass)
  }

  return (
    <div className="auth-wrap">
      <div className="auth-box">
        <div style={{ marginBottom: 14 }}>
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
            <ArrowLeft size={14} /> Back to Home
          </Link>
        </div>

        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div className="brand-mark" style={{ width: 48, height: 48, margin: '0 auto 12px', borderRadius: 12 }}>
            <Phone size={22} />
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Sign in to AuditFlow</h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 4 }}>
            Simulated Enterprise Authentication
          </p>
        </div>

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
                    <r.Icon size={18} />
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
              placeholder="Enter username (e.g. sushil, tejas, admin)"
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
            <input
              id="login-password"
              type="password"
              placeholder="Enter password"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div style={{ textAlign: 'center', marginTop: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
          Have an invitation code?{' '}
          <Link to="/register" style={{ color: 'var(--primary)', fontWeight: 700 }}>
            Register here
          </Link>
        </div>

        <div style={{ marginTop: 18, padding: '12px 14px', background: 'var(--bg)', borderRadius: 8, fontSize: 12, color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
          <strong style={{ color: 'var(--text)' }}>Demo Credentials:</strong><br />
          Manager: <code>tejas / manager123</code><br />
          Employee: <code>sushil / emp123</code> or <code>teja / emp123</code><br />
          Super Admin: <code>admin / admin123</code>
        </div>
      </div>
    </div>
  )
}
