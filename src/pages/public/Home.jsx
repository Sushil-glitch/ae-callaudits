import { Link, useNavigate } from 'react-router-dom'
import { Phone, Shield, Users, BarChart3, CheckCircle, ArrowRight, Clock, Lock } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

export default function Home() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const dashboardPath = user
    ? (user.role === 'admin' ? '/admin' : user.role === 'manager' ? '/manager' : '/employee')
    : '/login'

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header className="pub-nav">
        <div className="pub-nav-inner">
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: 18 }}>
            <div className="brand-mark"><Phone size={18} /></div>
            <span>AuditFlow</span>
          </Link>

          <div className="pub-links">
            <a href="#features" className="pub-link">Features</a>
            <a href="#roles" className="pub-link">Roles</a>
            <Link to="/register" className="pub-link">Invite Sign Up</Link>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            {user ? (
              <button className="btn btn-primary btn-sm" onClick={() => navigate(dashboardPath)}>
                Go to Dashboard <ArrowRight size={15} />
              </button>
            ) : (
              <>
                <Link to="/register" className="btn btn-outline btn-sm">Sign Up</Link>
                <Link to="/login" className="btn btn-primary btn-sm">Sign In</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="hero">
        <div>
          <div className="hero-badge">
            <Shield size={14} /> Enterprise Call Audit Platform (Simulated Demo)
          </div>
          <h1>Daily Call Audits, Approvals &amp; Team KPIs in One Place.</h1>
          <p>
            AuditFlow streamlines time-slot call reporting, client follow-ups, manager approvals,
            and executive escalations with strict role-based access control.
          </p>
          <div className="hero-cta">
            <Link to={user ? dashboardPath : '/login'} className="btn btn-primary">
              {user ? 'Open My Dashboard' : 'Sign In to Workspace'} <ArrowRight size={16} />
            </Link>
            <Link to="/register" className="btn btn-outline">
              Register with Invite Code
            </Link>
          </div>
          <div style={{ marginTop: 18, fontSize: 12.5, color: 'var(--text-muted)' }}>
            Note: Authentication, invitations, and automation rules are simulated client-side with localStorage persistence.
          </div>
        </div>

        <div className="card" style={{ padding: 24, boxShadow: 'var(--shadow-md)' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)', marginBottom: 14 }}>
            LIVE WORKFLOW SNAPSHOT
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { icon: Clock, color: '#2563EB', bg: '#EFF6FF', title: '4 Daily Audit Slots', desc: '11:00 AM, 2:00 PM, 4:45 PM & 7:30 PM structured KPIs' },
              { icon: CheckCircle, color: '#16A34A', bg: '#F0FDF4', title: 'Manager Review & Approvals', desc: 'Approve/reject missed slot reasons & audit corrections' },
              { icon: Lock, color: '#0891B2', bg: '#ECFEFF', title: 'Super Admin Governance', desc: 'Org-wide analytics, CSV exports, escalations & KPI rules' },
            ].map((item, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: 12, borderRadius: 10, background: 'var(--bg)' }}>
                <div className="metric-icon" style={{ background: item.bg, color: item.color, width: 38, height: 38 }}>
                  <item.icon size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{item.title}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="pub-section">
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 26, fontWeight: 800 }}>Built for Audit Accountability</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 15 }}>Connected workflows across every level of your organization.</p>
        </div>
        <div className="pub-grid-3">
          <div className="pub-feature-card">
            <BarChart3 size={22} color="#2563EB" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginTop: 12, marginBottom: 6 }}>Real-Time KPI Tracking</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Track total calls, pick rates, conversions, ignored calls, and sales points across daily slots and historical dates.
            </p>
          </div>
          <div className="pub-feature-card">
            <Users size={22} color="#7C3AED" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginTop: 12, marginBottom: 6 }}>Follow-ups &amp; Task Routing</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Employees manage client callbacks while managers assign priority tasks and monitor completion in real time.
            </p>
          </div>
          <div className="pub-feature-card">
            <Shield size={22} color="#0891B2" />
            <h3 style={{ fontSize: 17, fontWeight: 700, marginTop: 12, marginBottom: 6 }}>Escalations &amp; Audit Logs</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Flag underperformance, resolve escalations with audit trails, and export compliance reports to CSV.
            </p>
          </div>
        </div>
      </section>

      <section id="roles" className="pub-section" style={{ paddingTop: 12, paddingBottom: 64 }}>
        <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 20 }}>
          <div>
            <h3 style={{ fontSize: 20, fontWeight: 800 }}>Ready to explore AuditFlow?</h3>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>
              Sign in with one-click demo credentials for Employee, Manager, or Super Admin.
            </p>
          </div>
          <Link to="/login" className="btn btn-primary">
            Launch Demo Login <ArrowRight size={15} />
          </Link>
        </div>
      </section>
    </div>
  )
}
