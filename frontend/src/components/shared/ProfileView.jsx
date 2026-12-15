import { useState, useEffect } from 'react'
import { User, Save, ShieldCheck, KeyRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { apiFetch } from '../../services/api'

export default function ProfileView() {
  const { user, updateProfile } = useAuth()
  const { getStore } = useData()
  const { addToast } = useToast()
  const store = getStore()
  const team = store.teams.find(t => t.id === user.teamId)

  const [name, setName] = useState(user.name || '')
  const [email, setEmail] = useState(user.email || '')
  const [title, setTitle] = useState(user.title || '')
  const [saving, setSaving] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changingPwd, setChangingPwd] = useState(false)

  useEffect(() => {
    setName(user.name || '')
    setEmail(user.email || '')
    setTitle(user.title || '')
  }, [user.id, user.name, user.email, user.title])

  async function handleSave(e) {
    e.preventDefault()
    if (!name.trim() || !email.trim()) {
      addToast('Name and email are required.', 'warning')
      return
    }
    setSaving(true)
    try {
      await updateProfile({ name: name.trim(), email: email.trim(), title: title.trim() })
      addToast('Profile updated successfully.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to update profile.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault()
    if (!currentPassword || !newPassword) {
      addToast('Enter your current and new password.', 'warning')
      return
    }
    if (newPassword.length < 6) {
      addToast('New password must be at least 6 characters.', 'warning')
      return
    }
    if (newPassword !== confirmPassword) {
      addToast('New password and confirmation do not match.', 'warning')
      return
    }
    setChangingPwd(true)
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      addToast('Password changed successfully.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to change password.', 'error')
    } finally {
      setChangingPwd(false)
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><User size={24} /> My Profile</div>
          <div className="page-subtitle">Manage your personal workspace details</div>
        </div>
      </div>

      <div className="form-grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Account Information</div>
            <span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>
              <ShieldCheck size={13} /> {user.role === 'admin' ? 'Super Admin' : user.role}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
            <div className="avatar" style={{ width: 54, height: 54, fontSize: 20, background: user.avatarColor || '#2563EB' }}>
              {user.name?.[0]}
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 17 }}>{user.name}</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>@{user.username} &middot; {team?.name || 'Organization'}</div>
            </div>
          </div>

          <form onSubmit={handleSave}>
            <div className="field-group">
              <label className="field-label">Full Name</label>
              <input value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="field-group">
              <label className="field-label">Email Address</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <div className="field-group">
              <label className="field-label">Job Title</label>
              <input value={title} onChange={e => setTitle(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">Session &amp; Security Info</div>
          </div>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 14 }}>
            Your session is persisted in <code>localStorage</code> without storing passwords or secrets. Role assignments are strictly enforced via RBAC and can only be modified by a Super Admin.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, marginBottom: 22 }}>
            <div><strong>User ID:</strong> <code>{user.id}</code></div>
            <div><strong>Assigned Role:</strong> <span style={{ textTransform: 'capitalize' }}>{user.role}</span></div>
            <div><strong>Team:</strong> {team?.name || 'N/A'}</div>
            <div><strong>Auth Mode:</strong> JWT + Rotating Session Token</div>
          </div>

          <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 18 }}>
            <div style={{ fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
              <KeyRound size={15} /> Change Password
            </div>
            <form onSubmit={handleChangePassword}>
              <div className="field-group">
                <label className="field-label">Current Password</label>
                <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Enter current password" />
              </div>
              <div className="form-grid-2">
                <div className="field-group">
                  <label className="field-label">New Password</label>
                  <input type="password" minLength={6} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Min 6 characters" />
                </div>
                <div className="field-group">
                  <label className="field-label">Confirm Password</label>
                  <input type="password" minLength={6} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Re-enter new password" />
                </div>
              </div>
              <button type="submit" className="btn btn-outline btn-sm" disabled={changingPwd}>
                <KeyRound size={14} /> {changingPwd ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
