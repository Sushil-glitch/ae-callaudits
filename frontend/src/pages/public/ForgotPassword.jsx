import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { KeyRound, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function ForgotPassword() {
  const [identifier, setIdentifier] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const { resetPassword } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()

  function handleReset(e) {
    e.preventDefault()
    const res = resetPassword(identifier, newPassword)
    if (res.success) {
      addToast('Simulated password reset complete. You may now sign in.', 'success')
      navigate('/login')
    } else {
      addToast(res.error || 'Could not reset password.', 'error')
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
            <KeyRound size={20} />
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Reset Password</h1>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
            Simulated client-side password recovery
          </p>
        </div>

        <form onSubmit={handleReset}>
          <div className="field-group">
            <label className="field-label">Username or Email</label>
            <input placeholder="e.g. sushil or sushil@auditflow.io" value={identifier} onChange={e => setIdentifier(e.target.value)} />
          </div>
          <div className="field-group">
            <label className="field-label">New Password (min 6 chars)</label>
            <input type="password" placeholder="Enter new password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary btn-block">Reset Password</button>
        </form>
      </div>
    </div>
  )
}
