import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Phone, LogOut, Menu, X, Bell, LayoutDashboard, History, RefreshCw,
  BarChart3, AlertTriangle, CheckSquare, User, Users, Shield,
  Sliders, FileText, Cpu, Activity, Megaphone, ClipboardList
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'

const NAV_BY_ROLE = {
  employee: [
    { to: '/employee', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/employee/history', label: 'Audit History', icon: History },
    { to: '/employee/followups', label: 'Follow-ups', icon: RefreshCw },
    { to: '/employee/analytics', label: 'My Analytics', icon: BarChart3 },
    { to: '/employee/corrections', label: 'Missed & Corrections', icon: AlertTriangle },
    { to: '/employee/tasks', label: 'Assigned Tasks', icon: ClipboardList },
    { to: '/employee/notifications', label: 'Notifications', icon: Bell, badgeKey: 'unreadNotifs' },
    { to: '/employee/profile', label: 'Profile', icon: User },
  ],
  manager: [
    { to: '/manager', label: 'Team Overview', icon: LayoutDashboard, end: true },
    { to: '/manager/audits', label: 'Audit Monitoring', icon: ClipboardList },
    { to: '/manager/approvals', label: 'Missed Approvals', icon: CheckSquare, badgeKey: 'pendingApprovals' },
    { to: '/manager/followups', label: 'Follow-ups & Tasks', icon: RefreshCw },
    { to: '/manager/analytics', label: 'Team Analytics', icon: BarChart3 },
    { to: '/manager/escalations', label: 'Escalations', icon: AlertTriangle },
    { to: '/manager/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/manager/profile', label: 'Profile', icon: User },
  ],
  admin: [
    { to: '/admin', label: 'Org Dashboard', icon: Shield, end: true },
    { to: '/admin/users', label: 'Users & Teams', icon: Users },
    { to: '/admin/audits', label: 'Company Audits', icon: ClipboardList },
    { to: '/admin/config', label: 'Timing & KPIs', icon: Sliders },
    { to: '/admin/reports', label: 'Reports & CSV', icon: FileText },
    { to: '/admin/escalations', label: 'Escalations', icon: AlertTriangle, badgeKey: 'openEscalations' },
    { to: '/admin/automation', label: 'Automation', icon: Cpu },
    { to: '/admin/logs', label: 'Activity Logs', icon: Activity },
    { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/admin/settings', label: 'Settings', icon: User },
  ],
}

const ROLE_LABELS = {
  employee: 'Employee Workspace',
  manager: 'Manager Workspace',
  admin: 'Super Admin Console',
}

export default function Layout({ children }) {
  const { user, logout } = useAuth()
  const { getStore, getPendingApprovals } = useData()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  if (!user) return null
  const store = getStore()
  const unreadNotifs = store.notifications.filter(n => n.userId === user.id && !n.read).length
  const pendingApprovals = getPendingApprovals().length
  const openEscalations = store.escalations.filter(e => e.status === 'Open').length

  const badges = { unreadNotifs, pendingApprovals, openEscalations }
  const navItems = NAV_BY_ROLE[user.role] || NAV_BY_ROLE.employee

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <div className="app-layout">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Phone size={18} />
          </div>
          <span>AuditFlow</span>
          <button
            className="btn btn-ghost btn-xs"
            style={{ marginLeft: 'auto', display: sidebarOpen ? 'inline-flex' : 'none' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-section-label">{ROLE_LABELS[user.role]}</div>
          {navItems.map(item => {
            const count = item.badgeKey ? badges[item.badgeKey] : 0
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <item.icon size={17} />
                <span>{item.label}</span>
                {count > 0 && <span className="nav-badge">{count}</span>}
              </NavLink>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <div>{store.config.companyName}</div>
          <div style={{ marginTop: 2 }}>Client-side Simulated Demo</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <span className="topbar-role">{user.role === 'admin' ? 'Super Admin' : user.role}</span>
            <span className="sim-pill">Simulated Auth &amp; Local Data</span>
          </div>

          <div className="topbar-right">
            <button
              className="topbar-notif-btn"
              title="Notifications"
              onClick={() => navigate(user.role === 'employee' ? '/employee/notifications' : user.role === 'manager' ? '/manager/announcements' : '/admin/logs')}
            >
              <Bell size={17} />
              {unreadNotifs > 0 && <span className="notif-dot">{unreadNotifs}</span>}
            </button>

            <div className="topbar-user">
              <div className="topbar-avatar" style={{ background: user.avatarColor || '#2563EB' }}>
                {user.name?.[0] || 'U'}
              </div>
              <span className="topbar-username">{user.name}</span>
            </div>

            <button className="btn-signout" onClick={handleLogout} title="Sign Out">
              <LogOut size={15} />
              <span className="hide-xs">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="main-content">{children}</main>
      </div>
    </div>
  )
}
