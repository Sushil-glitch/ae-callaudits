import { Phone, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import ENV from '../config/env'

const roleTitles = {
  employee: 'Employee Dashboard',
  manager: 'Manager Dashboard',
  superadmin: 'Super Admin'
}

export default function Topbar() {
  const { user, logout } = useAuth()
  if (!user) return null

  const color = ENV.AVATAR_COLORS[user.name] || '#2563eb'

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="topbar-brand">
          <div className="brand-mark">
            <Phone size={18} />
          </div>
          <span>{ENV.APP_NAME}</span>
        </div>
        <div className="topbar-sep" />
        <span className="topbar-role">{roleTitles[user.role]}</span>
      </div>
      <div className="topbar-right">
        <div className="topbar-user">
          <div className="topbar-avatar" style={{ background: color }}>
            {user.name[0]}
          </div>
          <span className="topbar-username">{user.name}</span>
        </div>
        <button className="btn-signout" onClick={logout} title="Sign Out">
          <LogOut size={16} />
        </button>
      </div>
    </header>
  )
}
