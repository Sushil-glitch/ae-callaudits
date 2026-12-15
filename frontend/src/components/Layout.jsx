import { useState, useEffect } from 'react'
import { NavLink, Link, useNavigate } from 'react-router-dom'
import {
  Phone, LogOut, Menu, X, Bell, LayoutDashboard, History, RefreshCw,
  BarChart3, AlertTriangle, CheckSquare, User, Users, Shield,
  Sliders, FileText, Cpu, Activity, Megaphone, ClipboardList,
  Search, PanelLeftClose, PanelLeftOpen, Database, ArrowLeftRight, Plus, Check
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'

const NAV_BY_ROLE = {
  employee: [
    { section: 'Workspace', to: '/employee', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { section: 'Workspace', to: '/employee/history', label: 'Audit History', icon: History },
    { section: 'Workspace', to: '/employee/followups', label: 'Follow-ups', icon: RefreshCw },
    { section: 'Workspace', to: '/employee/analytics', label: 'My Analytics', icon: BarChart3 },
    { section: 'Requests', to: '/employee/corrections', label: 'Missed & Corrections', icon: AlertTriangle },
    { section: 'Requests', to: '/employee/tasks', label: 'Assigned Tasks', icon: ClipboardList },
    { section: 'Account', to: '/employee/notifications', label: 'Notifications', icon: Bell, badgeKey: 'unreadNotifs' },
    { section: 'Account', to: '/employee/profile', label: 'Profile', icon: User },
  ],
  manager: [
    { section: 'Team', to: '/manager', label: 'Team Overview', icon: LayoutDashboard, end: true },
    { section: 'Team', to: '/manager/audits', label: 'Audit Monitoring', icon: ClipboardList },
    { section: 'Team', to: '/manager/workbook', label: 'WorkBook Data', icon: Database },
    { section: 'Team', to: '/manager/approvals', label: 'Missed Approvals', icon: CheckSquare, badgeKey: 'pendingApprovals' },
    { section: 'Team', to: '/manager/followups', label: 'Follow-ups & Tasks', icon: RefreshCw },
    { section: 'Insights', to: '/manager/analytics', label: 'Team Analytics', icon: BarChart3 },
    { section: 'Insights', to: '/manager/escalations', label: 'Escalations', icon: AlertTriangle },
    { section: 'Account', to: '/manager/announcements', label: 'Announcements', icon: Megaphone },
    { section: 'Account', to: '/manager/profile', label: 'Profile', icon: User },
  ],
  admin: [
    { section: 'Overview', to: '/admin', label: 'Org Dashboard', icon: Shield, end: true },
    { section: 'Overview', to: '/admin/users', label: 'Users & Teams', icon: Users },
    { section: 'Overview', to: '/admin/audits', label: 'Company Audits', icon: ClipboardList },
    { section: 'Overview', to: '/admin/workbook', label: 'WorkBook Data', icon: Database },
    { section: 'Governance', to: '/admin/config', label: 'Timing & KPIs', icon: Sliders },
    { section: 'Governance', to: '/admin/reports', label: 'Reports & CSV', icon: FileText },
    { section: 'Governance', to: '/admin/escalations', label: 'Escalations', icon: AlertTriangle, badgeKey: 'openEscalations' },
    { section: 'System', to: '/admin/automation', label: 'Automation', icon: Cpu },
    { section: 'System', to: '/admin/logs', label: 'Activity Logs', icon: Activity },
    { section: 'System', to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
    { section: 'System', to: '/admin/settings', label: 'Settings', icon: User },
  ],
}

const EMPLOYEE_MOBILE_TABS = [
  { to: '/employee', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/employee/history', label: 'History', icon: History },
  { to: '/employee/followups', label: 'Follow-ups', icon: RefreshCw },
  { to: '/employee/tasks', label: 'Tasks', icon: ClipboardList },
  { to: '/employee/profile', label: 'Profile', icon: User },
]

export default function Layout({ children }) {
  const { user, logout, savedAccounts, switchAccount, prepareAddAccount } = useAuth()
  const { getStore, getPendingApprovals, markNotificationRead, markAllNotificationsRead } = useData()
  const { addToast } = useToast()
  const navigate = useNavigate()

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [switchOpen, setSwitchOpen] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [cmdQuery, setCmdQuery] = useState('')

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmdOpen(prev => !prev)
      }
      if (e.key === 'Escape') {
        setCmdOpen(false)
        setNotifOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  if (!user) return null
  const store = getStore()
  const myNotifs = store.notifications.filter(n => n.userId === user.id)
  const unreadNotifs = myNotifs.filter(n => !n.read).length
  const pendingApprovals = getPendingApprovals().length
  const openEscalations = store.escalations.filter(e => e.status === 'Open').length

  const badges = { unreadNotifs, pendingApprovals, openEscalations }
  const navItems = NAV_BY_ROLE[user.role] || NAV_BY_ROLE.employee
  const sections = [...new Set(navItems.map(i => i.section))]

  const cmdMatches = navItems.filter(i =>
    !cmdQuery.trim() || i.label.toLowerCase().includes(cmdQuery.toLowerCase())
  )

  async function handleLogout() {
    navigate('/', { replace: true })
    await logout()
  }

  return (
    <div className="app-layout">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`} aria-label="Primary Navigation">
        <div className="sidebar-brand">
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }} title="Go to Home">
            <div className="brand-mark"><Phone size={17} strokeWidth={1.7} /></div>
            <span>AuditFlow</span>
          </Link>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            style={{ marginLeft: 'auto' }}
            onClick={() => (sidebarOpen ? setSidebarOpen(false) : setCollapsed(c => !c))}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarOpen ? <X size={16} /> : collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        <nav className="sidebar-nav">
          {sections.map(sec => (
            <div key={sec}>
              <div className="sidebar-section-label">{sec}</div>
              {navItems.filter(i => i.section === sec).map(item => {
                const count = item.badgeKey ? badges[item.badgeKey] : 0
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={item.label}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  >
                    <item.icon size={17} strokeWidth={1.6} />
                    <span>{item.label}</span>
                    {count > 0 && <span className="nav-badge">{count}</span>}
                  </NavLink>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer" style={{ position: 'relative' }}>
          {switchOpen && (
            <div
              style={{
                position: 'absolute',
                bottom: 'calc(100% + 6px)',
                left: 12,
                right: 12,
                zIndex: 60,
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                boxShadow: 'var(--shadow-2, 0 12px 28px rgba(15, 23, 42, 0.16))',
                padding: 6,
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', padding: '4px 8px' }}>
                Switch Account
              </div>
              {savedAccounts.map(acc => {
                const isActive = acc.id === user.id
                const roleLabel = acc.role === 'admin' ? 'Super Admin' : acc.role === 'manager' ? 'Manager' : 'Employee'
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={async () => {
                      setSwitchOpen(false)
                      if (isActive) return
                      const res = await switchAccount(acc.id)
                      if (res.success) {
                        const dest = res.user.role === 'admin' ? '/admin' : res.user.role === 'manager' ? '/manager' : '/employee'
                        navigate(dest, { replace: true })
                        addToast(`Switched to ${res.user.name} (${roleLabel})`, 'success')
                      } else {
                        addToast(res.error || 'Session expired. Please sign in again.', 'warning')
                        prepareAddAccount()
                        navigate('/login')
                      }
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '7px 8px',
                      borderRadius: 7,
                      border: 'none',
                      background: isActive ? 'var(--primary-subtle)' : 'transparent',
                      color: 'var(--text)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontFamily: 'inherit',
                    }}
                  >
                    <div className="avatar-sm" style={{ background: acc.avatarColor || '#2563EB', flexShrink: 0 }}>
                      {acc.name?.[0] || 'U'}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {acc.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{roleLabel}</div>
                    </div>
                    {isActive && <Check size={14} color="var(--primary)" />}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => {
                  setSwitchOpen(false)
                  prepareAddAccount()
                  navigate('/login')
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px',
                  marginTop: 4,
                  borderTop: '1px solid var(--border-light)',
                  borderLeft: 'none',
                  borderRight: 'none',
                  borderBottom: 'none',
                  background: 'transparent',
                  color: 'var(--primary)',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <Plus size={14} /> Add / Sign in another user
              </button>
            </div>
          )}

          <button
            type="button"
            className="sidebar-user-card"
            onClick={() => setSwitchOpen(o => !o)}
            title="Switch User"
            style={{ width: '100%', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit' }}
          >
            <div className="avatar-sm" style={{ background: user.avatarColor || '#2563EB' }}>
              {user.name?.[0] || 'U'}
            </div>
            <div className="sidebar-user-meta" style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                {user.role === 'admin' ? 'Super Admin' : user.role}
              </div>
            </div>
            <ArrowLeftRight size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          </button>
        </div>
      </aside>

      <div className={`main-area ${collapsed ? 'rail' : ''}`}>
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>

            <button
              type="button"
              className="cmd-trigger"
              onClick={() => { setCmdQuery(''); setCmdOpen(true) }}
              aria-label="Open command palette"
            >
              <Search size={14} />
              <span className="cmd-label">Quick jump...</span>
              <span className="cmd-kbd">⌘K</span>
            </button>
          </div>

          <div className="topbar-right">
            <div className="popover-wrap">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setNotifOpen(o => !o)}
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell size={16} strokeWidth={1.6} />
                {unreadNotifs > 0 && <span className="notif-dot">{unreadNotifs}</span>}
              </button>

              {notifOpen && (
                <div className="popover-panel" role="region" aria-label="Notifications">
                  <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 13.5 }}>Notifications ({unreadNotifs})</strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {unreadNotifs > 0 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={async () => {
                            try {
                              await markAllNotificationsRead(user.id)
                              addToast('All notifications marked as read.', 'success')
                            } catch {
                              addToast('Failed to mark notifications read.', 'error')
                            }
                          }}
                        >
                          Mark all read
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => setNotifOpen(false)}
                        aria-label="Close notifications"
                        title="Close"
                        style={{ padding: '4px 6px' }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                  <div style={{ maxHeight: 280, overflowY: 'auto' }}>
                    {myNotifs.length === 0 ? (
                      <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
                        No notifications yet.
                      </div>
                    ) : myNotifs.slice(0, 8).map(n => (
                      <div
                        key={n.id}
                        onClick={async () => {
                          if (!n.read) {
                            await markNotificationRead(n.id).catch(() => {})
                            addToast('Marked as read.', 'success')
                          }
                        }}
                        style={{
                          padding: '10px 14px',
                          borderBottom: '1px solid var(--border-light)',
                          cursor: 'pointer',
                          background: n.read ? 'transparent' : 'var(--primary-subtle)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700, gap: 8 }}>
                          <span>{n.title}</span>
                          <span style={{ color: 'var(--text-muted)', fontWeight: 500, whiteSpace: 'nowrap' }}>{n.at}</span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{n.message}</div>
                      </div>
                    ))}
                  </div>
                  {user.role === 'employee' && (
                    <div style={{ padding: '8px 14px', borderTop: '1px solid var(--border-light)', textAlign: 'center' }}>
                      <Link to="/employee/notifications" onClick={() => setNotifOpen(false)} style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--primary)' }}>
                        View all notifications &rarr;
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout} aria-label="Sign Out">
              <LogOut size={14} strokeWidth={1.6} />
              <span className="hide-xs">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="main-content">{children}</main>

        {user.role === 'employee' && (
          <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
            {EMPLOYEE_MOBILE_TABS.map(tab => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) => `mobile-tab-item ${isActive ? 'active' : ''}`}
              >
                <tab.icon size={18} strokeWidth={1.6} />
                <span>{tab.label}</span>
              </NavLink>
            ))}
          </nav>
        )}
      </div>

      {cmdOpen && (
        <div className="modal-bg" onClick={() => setCmdOpen(false)} role="dialog" aria-modal="true" aria-label="Command Palette">
          <div className="modal" style={{ padding: 0, maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Search size={16} color="var(--text-muted)" />
              <input
                autoFocus
                placeholder="Type a page or action..."
                value={cmdQuery}
                onChange={e => setCmdQuery(e.target.value)}
                style={{ border: 'none', boxShadow: 'none', padding: 0, minHeight: 28 }}
              />
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setCmdOpen(false)}>Esc</button>
            </div>
            <div style={{ maxHeight: 300, overflowY: 'auto', padding: 8 }}>
              {cmdMatches.map(item => (
                <button
                  key={item.to}
                  type="button"
                  className="nav-item"
                  onClick={() => { navigate(item.to); setCmdOpen(false) }}
                >
                  <item.icon size={16} />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
