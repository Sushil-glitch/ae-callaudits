import { useState, useEffect } from 'react'
import { User, Save, ShieldCheck, KeyRound, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { apiFetch } from '../../services/api'

export default function ProfileView() {
  const { user, updateProfile } = useAuth()
  const { getStore } = useData()
  const { addToast } = useToast()
  const store = getStore()
  const userTeamIds = user.teamIds || (user.teamId ? [user.teamId] : [])
  const userTeams = store.teams.filter(t => userTeamIds.includes(t.id) || t.members?.some(m => m.userId === user.id))
  const teamLabel = userTeams.length > 0
    ? userTeams.map(t => t.name).join(', ')
    : user.role === 'admin'
      ? 'All Teams (Organization)'
      : 'Unassigned'
  const roleLabel = user.role === 'admin' ? 'Super Admin' : user.role === 'manager' ? 'Manager' : 'Employee'

  const [name, setName] = useState(user.name || '')
  const [email, setEmail] = useState(user.email || '')
  const [title, setTitle] = useState(user.title || '')
  const [saving, setSaving] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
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
            <span className="badge badge-primary">
              <ShieldCheck size={13} /> {roleLabel}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
            <div className="avatar" style={{ width: 54, height: 54, fontSize: 20, background: user.avatarColor || '#2563EB' }}>
              {user.name?.[0]}
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: 17 }}>{user.name}</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>@{user.username} &middot; {teamLabel}</div>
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
            <div className="card-title">Workspace &amp; Security</div>
            <span className="badge badge-done">Active</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 22, padding: 14, borderRadius: 10, background: 'var(--surface-subtle)', border: '1px solid var(--border-light)' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Username</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>@{user.username}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Role</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>{roleLabel}</div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Assigned Team{userTeams.length > 1 ? 's' : ''}</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>{teamLabel}</div>
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                <KeyRound size={15} /> Change Password
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setShowPasswords(v => !v)}
              >
                {showPasswords ? <><EyeOff size={13} /> Hide</> : <><Eye size={13} /> Show</>}
              </button>
            </div>
            <form onSubmit={handleChangePassword}>
              <div className="field-group">
                <label className="field-label">Current Password</label>
                <input type={showPasswords ? 'text' : 'password'} value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="Enter current password" />
              </div>
              <div className="form-grid-2">
                <div className="field-group">
                  <label className="field-label">New Password</label>
                  <input type={showPasswords ? 'text' : 'password'} minLength={6} value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Min 6 characters" />
                </div>
                <div className="field-group">
                  <label className="field-label">Confirm Password</label>
                  <input type={showPasswords ? 'text' : 'password'} minLength={6} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Re-enter new password" />
                </div>
              </div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={changingPwd}>
                <KeyRound size={14} /> {changingPwd ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
