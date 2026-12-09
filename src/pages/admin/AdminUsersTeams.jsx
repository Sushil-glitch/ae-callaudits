import { useState } from 'react'
import { Users, UserPlus, Ticket } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'

export default function AdminUsersTeams() {
  const { user } = useAuth()
  const { getStore, createUser, updateUser, createInvite, createTeam } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const [newUser, setNewUser] = useState({ name: '', username: '', email: '', role: 'employee', teamId: store.teams[0]?.id || 'team_alpha' })
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('employee')
  const [teamName, setTeamName] = useState('')
  const [teamTarget, setTeamTarget] = useState(150)

  function handleCreateUser(e) {
    e.preventDefault()
    if (!newUser.name.trim() || !newUser.username.trim() || !newUser.email.trim()) {
      addToast('Name, username, and email are required.', 'warning')
      return
    }
    const res = createUser(newUser, user.name)
    if (res?.success) {
      setNewUser({ name: '', username: '', email: '', role: 'employee', teamId: store.teams[0]?.id || 'team_alpha' })
      addToast(`User ${res.user.name} created.`, 'success')
    } else {
      addToast(res?.error || 'Could not create user.', 'error')
    }
  }

  function handleCreateInvite(e) {
    e.preventDefault()
    if (!inviteEmail.trim()) {
      addToast('Enter an email for the invitation.', 'warning')
      return
    }
    const inv = createInvite(inviteEmail, inviteRole, store.teams[0]?.id || 'team_alpha', user.name)
    setInviteEmail('')
    addToast(`Invitation code generated: ${inv.code}`, 'success')
  }

  function handleCreateTeam(e) {
    e.preventDefault()
    if (!teamName.trim()) {
      addToast('Enter a team name.', 'warning')
      return
    }
    const mgr = store.users.find(u => u.role === 'manager')
    createTeam(teamName, mgr?.id || user.id, teamTarget, 25, user.name)
    setTeamName('')
    addToast('Team created.', 'success')
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Users size={24} /> User, Role &amp; Team Management</div>
          <div className="page-subtitle">Manage accounts, RBAC roles, teams, and simulated invitations</div>
        </div>
      </div>

      <div className="form-grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <div className="card-header"><div className="card-title"><UserPlus size={17} /> Add User</div></div>
          <form onSubmit={handleCreateUser}>
            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label">Full Name</label>
                <input value={newUser.name} onChange={e => setNewUser(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Riya Patel" />
              </div>
              <div className="field-group">
                <label className="field-label">Username</label>
                <input value={newUser.username} onChange={e => setNewUser(p => ({ ...p, username: e.target.value }))} placeholder="riya" />
              </div>
            </div>
            <div className="form-grid-3">
              <div className="field-group">
                <label className="field-label">Email</label>
                <input type="email" value={newUser.email} onChange={e => setNewUser(p => ({ ...p, email: e.target.value }))} placeholder="riya@auditflow.io" />
              </div>
              <div className="field-group">
                <label className="field-label">Role</label>
                <select value={newUser.role} onChange={e => setNewUser(p => ({ ...p, role: e.target.value }))}>
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Super Admin</option>
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Team</label>
                <select value={newUser.teamId} onChange={e => setNewUser(p => ({ ...p, teamId: e.target.value }))}>
                  {store.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary btn-sm">Create User</button>
          </form>
        </div>

        <div className="card">
          <div className="card-header"><div className="card-title"><Ticket size={17} /> Invitations &amp; Teams</div></div>
          <form onSubmit={handleCreateInvite} style={{ marginBottom: 18 }}>
            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label">Invite Email</label>
                <input type="email" placeholder="auditor@auditflow.io" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label">Assigned Role</label>
                <select value={inviteRole} onChange={e => setInviteRole(e.target.value)}>
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-outline btn-sm">Generate Invite Code</button>
          </form>

          <form onSubmit={handleCreateTeam} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', paddingTop: 14, borderTop: '1px solid var(--border-light)' }}>
            <input style={{ flex: 2, minWidth: 140 }} placeholder="New team name" value={teamName} onChange={e => setTeamName(e.target.value)} />
            <input style={{ flex: 1, minWidth: 90 }} type="number" min="10" value={teamTarget} onChange={e => setTeamTarget(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm">Add Team</button>
          </form>
        </div>
      </div>

      <div className="section-head"><div className="section-title">Organization Users ({store.users.length})</div></div>
      <div className="tbl-wrap" style={{ marginBottom: 24 }}>
        <table className="tbl">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Team</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {store.users.map(u => (
              <tr key={u.id}>
                <td>
                  <div className="cell-with-avatar">
                    <div className="avatar-sm" style={{ background: u.avatarColor }}>{u.name[0]}</div>
                    <div><strong>{u.name}</strong><div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>@{u.username}</div></div>
                  </div>
                </td>
                <td>{u.email}</td>
                <td>
                  <select
                    style={{ width: 'auto', padding: '4px 8px', fontSize: 12.5 }}
                    value={u.role}
                    disabled={u.id === user.id}
                    onChange={e => { updateUser(u.id, { role: e.target.value }, user.name); addToast(`Updated ${u.name}'s role.`, 'success') }}
                  >
                    <option value="employee">employee</option>
                    <option value="manager">manager</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td>
                  <select
                    style={{ width: 'auto', padding: '4px 8px', fontSize: 12.5 }}
                    value={u.teamId}
                    onChange={e => { updateUser(u.id, { teamId: e.target.value }, user.name); addToast(`Updated ${u.name}'s team.`, 'success') }}
                  >
                    {store.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </td>
                <td><span className={`badge ${u.status === 'active' ? 'badge-done' : 'badge-missed'}`}>{u.status}</span></td>
                <td>
                  {u.id !== user.id && (
                    <button
                      className={`btn btn-xs ${u.status === 'active' ? 'btn-outline' : 'btn-green'}`}
                      onClick={() => updateUser(u.id, { status: u.status === 'active' ? 'inactive' : 'active' }, user.name)}
                    >
                      {u.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="section-head"><div className="section-title">Active Invitation Codes ({store.invites.length})</div></div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Code</th><th>Email</th><th>Role</th><th>Status</th></tr></thead>
          <tbody>
            {store.invites.map((inv, i) => (
              <tr key={i}>
                <td><code>{inv.code}</code></td>
                <td>{inv.email}</td>
                <td style={{ textTransform: 'capitalize' }}>{inv.role}</td>
                <td><span className={`badge ${inv.used ? 'badge-pending' : 'badge-done'}`}>{inv.used ? 'Used' : 'Available'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
