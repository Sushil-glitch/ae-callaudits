import { Link } from 'react-router-dom'
import { ShieldAlert, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

export default function Unauthorized() {
  const { user } = useAuth()
  const backPath = user
    ? (user.role === 'admin' ? '/admin' : user.role === 'manager' ? '/manager' : '/employee')
    : '/login'

  return (
    <div className="auth-wrap">
      <div className="auth-box" style={{ textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--red-subtle)', color: 'var(--red)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <ShieldAlert size={28} />
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 800 }}>403 — Unauthorized</h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '8px 0 22px' }}>
          You do not have permission to access this module with your current role.
        </p>
        <Link to={backPath} className="btn btn-primary">
          <ArrowLeft size={15} /> Return to My Dashboard
        </Link>
      </div>
    </div>
  )
}
