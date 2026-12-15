import { useState, useEffect } from 'react'
import { User, Save, ShieldCheck, KeyRound, Eye, EyeOff, Mail, Briefcase, Users } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { apiFetch } from '../../services/api'

const AVATAR_COLORS = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#DC2626', '#0891B2']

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
      ? 'Organization'
      : 'Unassigned'
  const roleLabel = user.role === 'admin' ? 'Super Admin' : user.role === 'manager' ? 'Manager' : 'Employee'

  const [name, setName] = useState(user.name || '')
  const [email, setEmail] = useState(user.email || '')
  const [title, setTitle] = useState(user.title || '')
  const [avatarColor, setAvatarColor] = useState(user.avatarColor || '#2563EB')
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
    setAvatarColor(user.avatarColor || '#2563EB')
  }, [user.id, user.name, user.email, user.title, user.avatarColor])

  async function handleSave(e) {
    e.preventDefault()
    if (!name.trim() || !email.trim()) {
      addToast('Name and email are required.', 'warning')
      return
    }
    setSaving(true)
    try {
      await updateProfile({ name: name.trim(), email: email.trim(), title: title.trim(), avatarColor })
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
      addToast('Password updated successfully.', 'success')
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
          <div className="page-subtitle">Manage your personal details, team info, and account password</div>
        </div>
      </div>

      {/* Top Profile Banner */}
      <div className="card" style={{ marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="avatar" style={{ width: 64, height: 64, fontSize: 24, background: avatarColor, flexShrink: 0 }}>
            {(name || user.name || '?')[0]}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 800, fontSize: 19 }}>{name || user.name}</span>
              <span className="badge badge-primary"><ShieldCheck size={12} /> {roleLabel}</span>
              <span className="badge badge-done">Active</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 6, fontSize: 13, color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Mail size={13} /> {email || user.email}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Users size={13} /> {teamLabel}</span>
              {(title || user.title) && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Briefcase size={13} /> {title || user.title}</span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Avatar Color</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {AVATAR_COLORS.map(c => (
              <button
                key={c}
                type="button"
                aria-label={`Select color ${c}`}
                onClick={() => setAvatarColor(c)}
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: c,
                  border: avatarColor === c ? '2px solid var(--text)' : '2px solid transparent',
                  cursor: 'pointer',
                  outline: avatarColor === c ? '2px solid var(--surface)' : 'none',
                  outlineOffset: -3,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="form-grid-2">
        <div className="card">
          <div className="card-header">
            <div className="card-title">Personal Details</div>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>@{user.username}</span>
          </div>

          <form onSubmit={handleSave}>
            <div className="field-group">
              <label className="field-label">Full Name</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Your full name" />
            </div>
            <div className="field-group">
              <label className="field-label">Email Address</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" />
            </div>
            <div className="field-group">
              <label className="field-label">Job Title</label>
              <input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Call Auditor" />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title"><KeyRound size={17} /> Password &amp; Security</div>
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
            <button type="submit" className="btn btn-primary" disabled={changingPwd}>
              <KeyRound size={15} /> {changingPwd ? 'Updating...' : 'Update Password'}
            </button>
          </form>

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border-light)', fontSize: 12.5, color: 'var(--text-muted)' }}>
            Role and team assignments are managed by your organization administrator.
          </div>
        </div>
      </div>
    </div>
  )
}
