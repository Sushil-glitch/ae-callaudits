import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserPlus, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function Register() {
  const [inviteCode, setInviteCode] = useState('')
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { registerWithInvite } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()

  function handleSubmit(e) {
    e.preventDefault()
    if (!inviteCode.trim() || !name.trim() || !username.trim() || !password) {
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
      <div className="auth-box">
        <div style={{ marginBottom: 14 }}>
          <Link to="/login" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>
            <ArrowLeft size={14} /> Back to Sign In
          </Link>
        </div>

        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div className="brand-mark" style={{ width: 46, height: 46, margin: '0 auto 12px', borderRadius: 12 }}>
            <UserPlus size={21} />
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Invitation Sign Up</h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            Roles are assigned strictly by your invitation code.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label">Invitation Code</label>
            <input placeholder="e.g. INV-EMP-2026" value={inviteCode} onChange={e => setInviteCode(e.target.value)} />
          </div>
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
            <input type="password" placeholder="Create password" value={password} onChange={e => setPassword(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary btn-block">Create Account</button>
        </form>

        <div style={{ marginTop: 16, padding: '10px 12px', background: 'var(--bg)', borderRadius: 8, fontSize: 12, color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
          <strong>Simulated Demo Invites:</strong><br />
          Employee Invite: <code>INV-EMP-2026</code> &middot; Manager Invite: <code>INV-MGR-2026</code>
        </div>
      </div>
    </div>
  )
}
