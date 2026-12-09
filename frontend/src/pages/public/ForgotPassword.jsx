import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { KeyRound, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'

export default function ForgotPassword() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''

  const [identifier, setIdentifier] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const { requestPasswordReset, resetPassword } = useAuth()
  const { addToast } = useToast()
  const navigate = useNavigate()

  async function handleRequest(e) {
    e.preventDefault()
    if (!identifier.trim()) {
      addToast('Enter your username or email.', 'warning')
      return
    }
    setLoading(true)
    const res = await requestPasswordReset(identifier)
    setLoading(false)
    if (res.success) {
      addToast('If your account exists, a reset link has been sent to your email.', 'success')
    } else {
      addToast(res.error || 'Could not process request.', 'error')
    }
  }

  async function handleReset(e) {
    e.preventDefault()
    if (newPassword.length < 8) {
      addToast('New password must be at least 8 characters.', 'warning')
      return
    }
    setLoading(true)
    const res = await resetPassword(token, newPassword)
    setLoading(false)
    if (res.success) {
      addToast('Password updated. You may now sign in.', 'success')
      navigate('/login')
    } else {
      addToast(res.error || 'Invalid or expired reset token.', 'error')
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
            {token ? 'Enter a new password for your account' : 'We will email you a password reset link'}
          </p>
        </div>

        {!token ? (
          <form onSubmit={handleRequest}>
            <div className="field-group">
              <label className="field-label" htmlFor="reset-ident">Username or Email</label>
              <input id="reset-ident" placeholder="e.g. sushil.ae@gmail.com" value={identifier} onChange={e => setIdentifier(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset}>
            <div className="field-group">
              <label className="field-label" htmlFor="reset-new-pw">New Password (min 8 chars)</label>
              <input id="reset-new-pw" type="password" placeholder="Enter new password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
