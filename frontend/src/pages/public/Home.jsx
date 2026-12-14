import { Link, useNavigate } from 'react-router-dom'
import {
  Phone, Shield, Users, BarChart3, CheckCircle, ArrowRight,
  Clock, Lock, Sun, Moon, Sparkles, Layers
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'

export default function Home() {
  const { user } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()

  const dashboardPath = user
    ? (user.role === 'admin' ? '/admin' : user.role === 'manager' ? '/manager' : '/employee')
    : '/login'

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header className="pub-nav">
        <div className="pub-nav-inner">
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: 18 }}>
            <div className="brand-mark"><Phone size={18} strokeWidth={1.7} /></div>
            <span>AuditFlow</span>
          </Link>

          <nav className="pub-links" aria-label="Homepage sections">
            <a href="#features" className="pub-link">Features</a>
            <a href="#how-it-works" className="pub-link">How It Works</a>
            <Link to="/register" className="pub-link">Invite Sign Up</Link>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {user ? (
              <button className="btn btn-primary btn-sm" onClick={() => navigate(dashboardPath)}>
                Dashboard <ArrowRight size={15} />
              </button>
            ) : (
              <>
                <Link to="/register" className="btn btn-outline btn-sm hide-xs">Sign Up</Link>
                <Link to="/login" className="btn btn-primary btn-sm">Sign In</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="hero-mesh">
        <section className="hero">
          <div>
            <div className="badge badge-primary" style={{ marginBottom: 16 }}>
              <Sparkles size={13} /> Enterprise Call Audit Platform (Simulated Demo)
            </div>
            <h1>
              Audit Every Call Slot.{' '}
              <span className="gradient-text">Improve Performance</span>
            </h1>
            <p style={{ fontSize: 16.5, color: 'var(--text-secondary)', marginBottom: 26, maxWidth: 540 }}>
              A calm, data-forward workspace for daily call audits, missed-slot approvals,
              client follow-ups, and executive escalations—backed by strict role-based access.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link to={user ? dashboardPath : '/login'} className="btn btn-primary">
                {user ? 'Open My Dashboard' : 'Sign In to Workspace'} <ArrowRight size={16} />
              </Link>
              <Link to="/register" className="btn btn-outline">
                Register with Invite Code
              </Link>
            </div>
            <div style={{ marginTop: 18, fontSize: 12.5, color: 'var(--text-muted)' }}>
              Client-side simulated authentication &amp; localStorage persistence for evaluation.
            </div>
          </div>

          <div className="hero-mockup">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Live Audit Snapshot
              </div>
              <span className="badge badge-done">94% On-Time SLA</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
              <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-subtle)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>DAILY CALLS</div>
                <div className="tabular" style={{ fontSize: 24, fontWeight: 800, marginTop: 2 }}>135</div>
              </div>
              <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-subtle)' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>PICK RATE</div>
                <div className="tabular" style={{ fontSize: 24, fontWeight: 800, color: 'var(--success)', marginTop: 2 }}>74%</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                { icon: Clock, color: '#2563EB', bg: 'var(--primary-subtle)', title: '4 Daily Audit Slots', desc: '11:00 AM, 2:00 PM, 4:45 PM & 7:30 PM' },
                { icon: CheckCircle, color: '#16A34A', bg: 'var(--success-bg)', title: 'Manager Approvals & SLAs', desc: 'Approve missed reasons & corrections' },
                { icon: Lock, color: '#0284C7', bg: 'var(--info-bg)', title: 'Super Admin Governance', desc: 'KPI targets, CSV exports & escalations' },
              ].map((item, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 10, borderRadius: 10, border: '1px solid var(--border-light)' }}>
                  <div className="metric-icon" style={{ background: item.bg, color: item.color, width: 36, height: 36 }}>
                    <item.icon size={17} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Trust Strip */}
      <div style={{ borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', background: 'var(--surface)', padding: '18px 24px' }}>
        <div style={{ maxWidth: 1240, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Designed for High-Velocity Audit Teams
          </span>
          <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', fontSize: 13.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
            <span>Alpha Sales Ops</span>
            <span>Enterprise Support</span>
            <span>RevOps QA</span>
            <span>Compliance Desk</span>
          </div>
        </div>
      </div>

      <section id="features" className="pub-section">
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 28, fontWeight: 800 }}>Built for Audit Accountability</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 15, marginTop: 4 }}>Connected workflows across Employees, Managers, and Super Admins.</p>
        </div>
        <div className="pub-grid-3">
          <div className="pub-feature-card">
            <div className="metric-icon" style={{ background: 'var(--primary-subtle)', color: 'var(--primary)', marginBottom: 14 }}>
              <BarChart3 size={20} />
            </div>
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>Real-Time KPI Tracking</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Monitor total calls, pick rates, conversions, and sales points across daily slots and historical trends.
            </p>
          </div>
          <div className="pub-feature-card">
            <div className="metric-icon" style={{ background: 'var(--purple-subtle)', color: 'var(--purple)', marginBottom: 14 }}>
              <Users size={20} />
            </div>
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>Follow-ups &amp; Task Routing</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Employees log client callbacks while managers assign priority tasks and review completion.
            </p>
          </div>
          <div className="pub-feature-card">
            <div className="metric-icon" style={{ background: 'var(--info-bg)', color: 'var(--info)', marginBottom: 14 }}>
              <Shield size={20} />
            </div>
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>Escalations &amp; Governance</h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              Flag missed SLAs, resolve escalations with audit trails, configure KPIs, and export CSV reports.
            </p>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="pub-section" style={{ paddingTop: 12 }}>
        <div style={{ marginBottom: 22 }}>
          <h2 style={{ fontSize: 26, fontWeight: 800 }}>How It Works</h2>
        </div>
        <div className="pub-grid-3">
          {[
            { step: '01', title: 'Submit Daily Slots', desc: 'Auditors log calls, answered, conversions, and sales points across 4 structured time slots.' },
            { step: '02', title: 'Manager Review', desc: 'Managers approve missed reasons, verify correction requests, and assign follow-up tasks.' },
            { step: '03', title: 'Executive Insights', desc: 'Super Admins track org-wide KPIs, resolve escalations, and export audit-ready reports.' },
          ].map(s => (
            <div key={s.step} className="card">
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--primary)', marginBottom: 8 }}>STEP {s.step}</div>
              <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>{s.title}</div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{s.desc}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="pub-section" style={{ paddingTop: 12, paddingBottom: 56 }}>
        <div className="card" style={{ background: 'var(--brand-gradient)', color: '#fff', border: 'none', padding: 32, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 20 }}>
          <div>
            <h3 style={{ fontSize: 22, fontWeight: 800 }}>Ready to manage your call audits?</h3>
            <p style={{ fontSize: 14, opacity: 0.9, marginTop: 4 }}>
              Sign in with your organization account or register using an invitation code.
            </p>
          </div>
          <Link to="/login" className="btn" style={{ background: '#fff', color: '#1E40AF' }}>
            Sign In to AuditFlow <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <footer className="pub-footer">
        <div className="pub-footer-inner">
          <div className="pub-footer-grid">
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 16, color: 'var(--text)', marginBottom: 10 }}>
                <Layers size={18} color="var(--primary)" /> AuditFlow
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: 320, marginBottom: 12 }}>
                Enterprise call audit tracking, missed-slot approvals, team escalations, and real-time WorkBook synchronization.
              </p>
              <span className="badge badge-info">Asia/Kolkata (IST)</span>
            </div>

            <div>
              <div className="pub-footer-heading">Platform</div>
              <ul className="pub-footer-links">
                <li><a href="#features">Features</a></li>
                <li><a href="#how-it-works">How It Works</a></li>
                <li><Link to="/login">Sign In</Link></li>
                <li><Link to="/register">Register with Invite</Link></li>
              </ul>
            </div>

            <div>
              <div className="pub-footer-heading">Audit Schedule</div>
              <ul className="pub-footer-links">
                <li><span>Slot 1 &middot; 11:00 AM IST</span></li>
                <li><span>Slot 2 &middot; 02:00 PM IST</span></li>
                <li><span>Slot 3 &middot; 04:45 PM IST</span></li>
                <li><span>Slot 4 &middot; 07:30 PM IST</span></li>
              </ul>
            </div>

            <div>
              <div className="pub-footer-heading">Account &amp; Support</div>
              <ul className="pub-footer-links">
                <li><Link to="/forgot-password">Reset Password</Link></li>
                <li><span>Role-Based Access Control</span></li>
                <li><span>WorkBook External API v1.1</span></li>
                <li><span>hr.akshara@gmail.com</span></li>
              </ul>
            </div>
          </div>

          <div className="pub-footer-bottom">
            <span>&copy; {new Date().getFullYear()} AuditFlow &middot; Enterprise Call Audit Management</span>
            <span>Synced with Neon PostgreSQL &amp; WorkBook</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
