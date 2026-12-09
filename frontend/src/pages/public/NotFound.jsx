import { Link } from 'react-router-dom'
import { FileQuestion, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

export default function NotFound() {
  const { user } = useAuth()
  const backPath = user
    ? (user.role === 'admin' ? '/admin' : user.role === 'manager' ? '/manager' : '/employee')
    : '/'

  return (
    <div className="auth-wrap">
      <div className="auth-box" style={{ textAlign: 'center' }}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--primary-subtle)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <FileQuestion size={28} />
        </div>
        <h1 style={{ fontSize: 24, fontWeight: 800 }}>404 — Page Not Found</h1>
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '8px 0 22px' }}>
          The route you requested does not exist in AuditFlow.
        </p>
        <Link to={backPath} className="btn btn-primary">
          <ArrowLeft size={15} /> {user ? 'Go to Dashboard' : 'Go to Home'}
        </Link>
      </div>
    </div>
  )
}
