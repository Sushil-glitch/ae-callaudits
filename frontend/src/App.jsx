import { useState, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { PhoneCall } from 'lucide-react'
import { useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import Toast from './components/Toast'

// Public Pages
import Home from './pages/public/Home'
import Login from './pages/Login'
import Register from './pages/public/Register'
import ForgotPassword from './pages/public/ForgotPassword'
import Unauthorized from './pages/public/Unauthorized'
import NotFound from './pages/public/NotFound'

// Shared Pages
import ProfileView from './components/shared/ProfileView'
import NotificationsView from './components/shared/NotificationsView'
import AnnouncementsView from './components/shared/AnnouncementsView'
import WorkbookDataView from './components/shared/WorkbookDataView'

// Employee Pages
import EmployeeDashboard from './pages/EmployeeDashboard'
import AuditHistory from './pages/employee/AuditHistory'
import EmployeeFollowUps from './pages/employee/EmployeeFollowUps'
import EmployeeAnalytics from './pages/employee/EmployeeAnalytics'
import MissedCorrections from './pages/employee/MissedCorrections'
import EmployeeTasks from './pages/employee/EmployeeTasks'

// Manager Pages
import ManagerDashboard from './pages/ManagerDashboard'
import ManagerAudits from './pages/manager/ManagerAudits'
import ManagerApprovals from './pages/manager/ManagerApprovals'
import ManagerFollowupsTasks from './pages/manager/ManagerFollowupsTasks'
import ManagerAnalytics from './pages/manager/ManagerAnalytics'
import ManagerEscalations from './pages/manager/ManagerEscalations'

// Super Admin Pages
import SuperAdminDashboard from './pages/SuperAdminDashboard'
import AdminUsersTeams from './pages/admin/AdminUsersTeams'
import AdminAudits from './pages/admin/AdminAudits'
import AdminConfig from './pages/admin/AdminConfig'
import AdminReports from './pages/admin/AdminReports'
import AdminEscalations from './pages/admin/AdminEscalations'
import AdminAutomation from './pages/admin/AdminAutomation'
import AdminLogs from './pages/admin/AdminLogs'
import AdminSettings from './pages/admin/AdminSettings'

function getDashboardPath(role) {
  if (role === 'admin') return '/admin'
  if (role === 'manager') return '/manager'
  return '/employee'
}

function ProtectedRoute({ children, allowedRoles }) {
  const { user, authReady } = useAuth()
  if (!authReady) return null
  if (!user) return <Navigate to="/" replace />
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />
  }
  return <Layout>{children}</Layout>
}

function PublicOnlyRoute({ children }) {
  const { user, authReady } = useAuth()
  if (!authReady) return null
  if (user) return <Navigate to={getDashboardPath(user.role)} replace />
  return children
}

export default function App() {
  const { authReady } = useAuth()
  const [minElapsed, setMinElapsed] = useState(false)
  const [hideSplash, setHideSplash] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setMinElapsed(true), 420)
    return () => clearTimeout(t)
  }, [])

  const ready = authReady && minElapsed
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => setHideSplash(true), 360)
    return () => clearTimeout(t)
  }, [ready])

  return (
    <>
      {!hideSplash && (
        <div className={`app-splash ${ready ? 'done' : ''}`} role="status" aria-live="polite" aria-label="Loading AuditFlow">
          <div className="app-splash-logo">
            <PhoneCall size={24} color="#FFFFFF" strokeWidth={2} />
          </div>
          <div className="app-splash-title">AuditFlow</div>
          <div className="app-splash-bar"><div className="app-splash-bar-fill" /></div>
          <div className="app-splash-sub">Preparing your workspace...</div>
        </div>
      )}
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<PublicOnlyRoute><Login /></PublicOnlyRoute>} />
        <Route path="/register" element={<PublicOnlyRoute><Register /></PublicOnlyRoute>} />
        <Route path="/forgot-password" element={<PublicOnlyRoute><ForgotPassword /></PublicOnlyRoute>} />
        <Route path="/unauthorized" element={<Unauthorized />} />

        {/* Employee Routes */}
        <Route path="/employee" element={<ProtectedRoute allowedRoles={['employee']}><EmployeeDashboard /></ProtectedRoute>} />
        <Route path="/employee/history" element={<ProtectedRoute allowedRoles={['employee']}><AuditHistory /></ProtectedRoute>} />
        <Route path="/employee/followups" element={<ProtectedRoute allowedRoles={['employee']}><EmployeeFollowUps /></ProtectedRoute>} />
        <Route path="/employee/analytics" element={<ProtectedRoute allowedRoles={['employee']}><EmployeeAnalytics /></ProtectedRoute>} />
        <Route path="/employee/corrections" element={<ProtectedRoute allowedRoles={['employee']}><MissedCorrections /></ProtectedRoute>} />
        <Route path="/employee/tasks" element={<ProtectedRoute allowedRoles={['employee']}><EmployeeTasks /></ProtectedRoute>} />
        <Route path="/employee/notifications" element={<ProtectedRoute allowedRoles={['employee']}><NotificationsView /></ProtectedRoute>} />
        <Route path="/employee/profile" element={<ProtectedRoute allowedRoles={['employee']}><ProfileView /></ProtectedRoute>} />

        {/* Manager Routes */}
        <Route path="/manager" element={<ProtectedRoute allowedRoles={['manager']}><ManagerDashboard /></ProtectedRoute>} />
        <Route path="/manager/audits" element={<ProtectedRoute allowedRoles={['manager']}><ManagerAudits /></ProtectedRoute>} />
        <Route path="/manager/workbook" element={<ProtectedRoute allowedRoles={['manager']}><WorkbookDataView /></ProtectedRoute>} />
        <Route path="/manager/approvals" element={<ProtectedRoute allowedRoles={['manager']}><ManagerApprovals /></ProtectedRoute>} />
        <Route path="/manager/followups" element={<ProtectedRoute allowedRoles={['manager']}><ManagerFollowupsTasks /></ProtectedRoute>} />
        <Route path="/manager/analytics" element={<ProtectedRoute allowedRoles={['manager']}><ManagerAnalytics /></ProtectedRoute>} />
        <Route path="/manager/escalations" element={<ProtectedRoute allowedRoles={['manager']}><ManagerEscalations /></ProtectedRoute>} />
        <Route path="/manager/announcements" element={<ProtectedRoute allowedRoles={['manager']}><AnnouncementsView canPost /></ProtectedRoute>} />
        <Route path="/manager/profile" element={<ProtectedRoute allowedRoles={['manager']}><ProfileView /></ProtectedRoute>} />

        {/* Super Admin Routes */}
        <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><SuperAdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['admin']}><AdminUsersTeams /></ProtectedRoute>} />
        <Route path="/admin/audits" element={<ProtectedRoute allowedRoles={['admin']}><AdminAudits /></ProtectedRoute>} />
        <Route path="/admin/workbook" element={<ProtectedRoute allowedRoles={['admin']}><WorkbookDataView /></ProtectedRoute>} />
        <Route path="/admin/config" element={<ProtectedRoute allowedRoles={['admin']}><AdminConfig /></ProtectedRoute>} />
        <Route path="/admin/reports" element={<ProtectedRoute allowedRoles={['admin']}><AdminReports /></ProtectedRoute>} />
        <Route path="/admin/escalations" element={<ProtectedRoute allowedRoles={['admin']}><AdminEscalations /></ProtectedRoute>} />
        <Route path="/admin/automation" element={<ProtectedRoute allowedRoles={['admin']}><AdminAutomation /></ProtectedRoute>} />
        <Route path="/admin/logs" element={<ProtectedRoute allowedRoles={['admin']}><AdminLogs /></ProtectedRoute>} />
        <Route path="/admin/announcements" element={<ProtectedRoute allowedRoles={['admin']}><AnnouncementsView canPost /></ProtectedRoute>} />
        <Route path="/admin/settings" element={<ProtectedRoute allowedRoles={['admin']}><AdminSettings /></ProtectedRoute>} />
        <Route path="/superadmin" element={<Navigate to="/admin" replace />} />

        {/* 404 */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Toast />
    </>
  )
}
