import { useState } from 'react'
import { Users, UserPlus, Ticket, Eye } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useToast } from '../../context/ToastContext'
import { isValidEmail } from '../../utils/helpers'
import Modal from '../../components/Modal'
import Drawer from '../../components/Drawer'

export default function AdminUsersTeams() {
  const { user } = useAuth()
  const { getStore, createUser, updateUser, createInvite, createTeam } = useData()
  const { addToast } = useToast()
  const store = getStore()

  const [tab, setTab] = useState('users')
  const [roleFilter, setRoleFilter] = useState('all')
  const [selectedIds, setSelectedIds] = useState([])
  const [inviteOpen, setInviteOpen] = useState(false)
  const [drawerUser, setDrawerUser] = useState(null)

  const [newUser, setNewUser] = useState({ name: '', username: '', email: '', role: 'employee', teamId: store.teams[0]?.id || 'team_alpha' })
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('employee')
  const [inviteTeam, setInviteTeam] = useState(store.teams[0]?.id || 'team_alpha')
  const [teamName, setTeamName] = useState('')
  const [teamTarget, setTeamTarget] = useState(150)

  const filteredUsers = store.users.filter(u => roleFilter === 'all' || u.role === roleFilter)

  function toggleSelect(id) {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  async function handleBulkStatus(status) {
    try {
      await Promise.all(selectedIds.filter(id => id !== user.id).map(id => updateUser(id, { status }, user.name)))
      addToast(`Updated ${selectedIds.length} user(s) to ${status}.`, 'success')
      setSelectedIds([])
    } catch (err) {
      addToast(err.message || 'Failed to update selected users.', 'error')
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault()
    if (!newUser.name.trim() || !newUser.username.trim() || !isValidEmail(newUser.email)) {
      addToast('Enter a valid name, username, and email address.', 'warning')
      return
    }
    const res = await createUser(newUser, user.name)
    if (res?.success) {
      setNewUser({ name: '', username: '', email: '', role: 'employee', teamId: store.teams[0]?.id || '' })
      addToast(`User ${res.user.name} created.`, 'success')
    } else {
      addToast(res?.error || 'Could not create user.', 'error')
    }
  }

  async function handleCreateInvite(e) {
    e.preventDefault()
    if (!isValidEmail(inviteEmail)) {
      addToast('Enter a valid email address for the invitation.', 'warning')
      return
    }
    try {
      const inv = await createInvite(inviteEmail, inviteRole, inviteTeam, user.name)
      setInviteEmail('')
      setInviteOpen(false)
      addToast(`Invitation code generated: ${inv.code}`, 'success')
    } catch (err) {
      addToast(err.message || 'Failed to generate invitation.', 'error')
    }
  }

  async function handleCreateTeam(e) {
    e.preventDefault()
    if (!teamName.trim()) {
      addToast('Enter a team name.', 'warning')
      return
    }
    try {
      const mgr = store.users.find(u => u.role === 'MANAGER' || u.role === 'manager')
      await createTeam(teamName, mgr?.id || user.id, teamTarget, 25, user.name)
      setTeamName('')
      addToast('Team created.', 'success')
    } catch (err) {
      addToast(err.message || 'Failed to create team.', 'error')
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-title"><Users size={24} /> User, Role &amp; Team Management</div>
          <div className="page-subtitle">Manage accounts, RBAC roles, teams, and invitations</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setInviteOpen(true)}>
          <Ticket size={14} /> Invite User
        </button>
      </div>

      <div className="tabs-line" role="tablist">
        <button className={`tab-line-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>Users ({store.users.length})</button>
        <button className={`tab-line-btn ${tab === 'teams' ? 'active' : ''}`} onClick={() => setTab('teams')}>Teams ({store.teams.length})</button>
        <button className={`tab-line-btn ${tab === 'invites' ? 'active' : ''}`} onClick={() => setTab('invites')}>Invitations ({store.invites.length})</button>
      </div>

      {tab === 'users' && (
        <>
          <div className="filter-bar">
            {['all', 'employee', 'manager', 'admin'].map(r => (
              <button
                key={r}
                type="button"
                className={`btn btn-xs ${roleFilter === r ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setRoleFilter(r)}
                style={{ textTransform: 'capitalize' }}
              >
                {r === 'all' ? 'All Roles' : r}
              </button>
            ))}
          </div>

          {selectedIds.length > 0 && (
            <div className="bulk-bar">
              <strong style={{ fontSize: 13 }}>{selectedIds.length} selected</strong>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-green btn-xs" onClick={() => handleBulkStatus('active')}>Activate</button>
                <button className="btn btn-red btn-xs" onClick={() => handleBulkStatus('inactive')}>Deactivate</button>
                <button className="btn btn-outline btn-xs" onClick={() => setSelectedIds([])}>Clear</button>
              </div>
            </div>
          )}

          <div className="tbl-wrap" style={{ marginBottom: 24 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: 38 }}></th>
                  <th>User</th>
                  <th>Role</th>
                  <th>Team</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map(u => (
                  <tr key={u.id}>
                    <td>
                      <input
                        type="checkbox"
                        style={{ width: 16, height: 16, minHeight: 16 }}
                        checked={selectedIds.includes(u.id)}
                        onChange={() => toggleSelect(u.id)}
                        aria-label={`Select ${u.name}`}
                      />
                    </td>
                    <td>
                      <div className="cell-with-avatar">
                        <div className="avatar-sm" style={{ background: u.avatarColor }}>{u.name[0]}</div>
                        <div>
                          <strong>{u.name}</strong>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <select
                        style={{ width: 'auto', padding: '4px 8px', fontSize: 12.5, minHeight: 32 }}
                        value={u.role === 'SUPER_ADMIN' ? 'admin' : u.role === 'MANAGER' ? 'manager' : 'employee'}
                        disabled={u.id === user.id}
                        onChange={async e => {
                          try {
                            await updateUser(u.id, { role: e.target.value }, user.name)
                            addToast(`Updated ${u.name}'s role.`, 'success')
                          } catch (err) {
                            addToast(err.message || 'Failed to update role.', 'error')
                          }
                        }}
                      >
                        <option value="employee">employee</option>
                        <option value="manager">manager</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td>
                      <select
                        style={{ width: 'auto', padding: '4px 8px', fontSize: 12.5, minHeight: 32 }}
                        value={u.teams?.[0]?.id || u.teamId || ''}
                        onChange={async e => {
                          if (!e.target.value) return
                          try {
                            await updateUser(u.id, { teamId: e.target.value }, user.name)
                            addToast(`Updated ${u.name}'s team.`, 'success')
                          } catch (err) {
                            addToast(err.message || 'Failed to update team.', 'error')
                          }
                        }}
                      >
                        <option value="">Unassigned</option>
                        {store.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    </td>
                    <td><span className={`badge ${u.isActive !== false && u.status !== 'inactive' ? 'badge-done' : 'badge-missed'}`}>{u.isActive !== false && u.status !== 'inactive' ? 'active' : 'inactive'}</span></td>
                    <td>
                      <button className="btn btn-outline btn-xs" onClick={() => setDrawerUser(u)}>
                        <Eye size={13} /> Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <div className="card-header"><div className="card-title"><UserPlus size={17} /> Quick Add User</div></div>
            <form onSubmit={handleCreateUser}>
              <div className="form-grid-3">
                <div className="field-group"><label className="field-label">Full Name</label><input value={newUser.name} onChange={e => setNewUser(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Riya Patel" /></div>
                <div className="field-group"><label className="field-label">Username</label><input value={newUser.username} onChange={e => setNewUser(p => ({ ...p, username: e.target.value }))} placeholder="riya" /></div>
                <div className="field-group"><label className="field-label">Email</label><input type="email" value={newUser.email} onChange={e => setNewUser(p => ({ ...p, email: e.target.value }))} placeholder="riya@auditflow.io" /></div>
              </div>
              <button type="submit" className="btn btn-primary btn-sm">Create User</button>
            </form>
          </div>
        </>
      )}

      {tab === 'teams' && (
        <div className="card">
          <div className="card-header"><div className="card-title">Teams</div></div>
          <form onSubmit={handleCreateTeam} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
            <input style={{ flex: 2, minWidth: 160 }} placeholder="New team name" value={teamName} onChange={e => setTeamName(e.target.value)} />
            <input style={{ flex: 1, minWidth: 100 }} type="number" min="10" value={teamTarget} onChange={e => setTeamTarget(e.target.value)} />
            <button type="submit" className="btn btn-primary btn-sm">Add Team</button>
          </form>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Team Name</th><th>Daily Target</th><th>Conv Target</th><th>Members</th></tr></thead>
              <tbody>
                {store.teams.map(t => (
                  <tr key={t.id}>
                    <td><strong>{t.name}</strong></td>
                    <td className="tabular">{t.targetCalls} calls</td>
                    <td className="tabular">{t.targetConversion}%</td>
                    <td className="tabular">{t.members?.length ?? store.users.filter(u => u.teams?.[0]?.id === t.id).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'invites' && (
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
      )}

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        description="Generate a simulated invitation code locked to a specific role and team."
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setInviteOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={handleCreateInvite}>Generate Invite</button>
          </>
        }
      >
        <div className="field-group">
          <label className="field-label">Email Address</label>
          <input type="email" placeholder="auditor@auditflow.io" value={inviteEmail} onChange={e => setInviteEmail(e.target.value)} />
        </div>
        <div className="form-grid-2">
          <div className="field-group">
            <label className="field-label">Role</label>
            <select value={inviteRole} onChange={e => setInviteRole(e.target.value)}>
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
            </select>
          </div>
          <div className="field-group">
            <label className="field-label">Team</label>
            <select value={inviteTeam} onChange={e => setInviteTeam(e.target.value)}>
              {store.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
        </div>
      </Modal>

      <Drawer
        open={!!drawerUser}
        onClose={() => setDrawerUser(null)}
        title={drawerUser?.name || 'User Details'}
        subtitle={drawerUser?.email}
      >
        {drawerUser && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="avatar" style={{ background: drawerUser.avatarColor }}>{drawerUser.name[0]}</div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 16 }}>{drawerUser.name}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>@{drawerUser.username} &middot; {drawerUser.title}</div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <span className="badge badge-primary" style={{ textTransform: 'capitalize' }}>{drawerUser.role}</span>
              <span className={`badge ${drawerUser.status === 'active' ? 'badge-done' : 'badge-missed'}`}>{drawerUser.status}</span>
            </div>
            <div>
              <strong style={{ fontSize: 13 }}>Recent Activity</strong>
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {store.activityLogs.filter(l => l.actorName === drawerUser.name).slice(0, 5).map(l => (
                  <div key={l.id} style={{ padding: 10, borderRadius: 8, background: 'var(--surface-subtle)', fontSize: 12.5 }}>
                    <div>{l.action}</div>
                    <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{l.timestamp}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  )
}
