const { Pool } = require('pg')
const bcrypt = require('bcryptjs')

const connectionString = process.env.DATABASE_URL

const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
    })
  : null

async function query(text, params = []) {
  if (!pool) {
    throw new Error('DATABASE_URL is not configured in backend/.env')
  }
  return pool.query(text, params)
}

async function initDatabase() {
  if (!pool) {
    console.warn('[DB] DATABASE_URL not set in backend/.env — skipping Neon Postgres initialization.')
    return false
  }

  await query(`
    CREATE TABLE IF NOT EXISTS org_config (
      id INTEGER PRIMARY KEY DEFAULT 1,
      company_name TEXT NOT NULL DEFAULT 'AuditFlow Corp',
      daily_call_target INTEGER NOT NULL DEFAULT 160,
      min_pick_rate INTEGER NOT NULL DEFAULT 65,
      min_conversion_rate INTEGER NOT NULL DEFAULT 25,
      grace_minutes INTEGER NOT NULL DEFAULT 15,
      slots JSONB NOT NULL DEFAULT '[{"id":"s1","label":"11:00 AM","deadline":"11:15 AM"},{"id":"s2","label":"2:00 PM","deadline":"2:15 PM"},{"id":"s3","label":"4:45 PM","deadline":"5:00 PM"},{"id":"s4","label":"7:30 PM","deadline":"7:45 PM"}]'::jsonb
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      manager_id TEXT,
      target_calls INTEGER NOT NULL DEFAULT 160,
      target_conversion INTEGER NOT NULL DEFAULT 25,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('employee', 'manager', 'admin')),
      team_id TEXT DEFAULT '',
      avatar_color TEXT DEFAULT '#2563eb',
      status TEXT NOT NULL DEFAULT 'active',
      title TEXT DEFAULT 'Call Auditor',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS invites (
      code TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('employee', 'manager')),
      team_id TEXT DEFAULT '',
      used BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS audits (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      audit_date TEXT NOT NULL,
      slots JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (user_id, audit_date)
    );

    CREATE TABLE IF NOT EXISTS followups (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      followup_date TEXT NOT NULL,
      contact TEXT NOT NULL,
      phone TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      assignee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assigned_by TEXT NOT NULL,
      title TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS correction_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      audit_date TEXT NOT NULL,
      slot_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      proposed_calls INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      reviewed_by TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS escalations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      employee_name TEXT NOT NULL,
      escalated_by TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      resolution_note TEXT DEFAULT '',
      resolved_by TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      author_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT 'all',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS automations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      trigger_expr TEXT NOT NULL,
      condition_expr TEXT DEFAULT '',
      action_expr TEXT NOT NULL,
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      actor_name TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `)

  // Ensure default org config row exists
  await query(`INSERT INTO org_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING`)

  // Seed ONLY user logins if users table is empty
  const { rows: existingUsers } = await query(`SELECT COUNT(*)::int AS count FROM users`)
  if (existingUsers[0].count === 0) {
    const seedUsers = [
      { id: 'usr_tejas', username: 'tejas', name: 'Tejas', email: 'tejas@auditflow.io', pass: 'manager123', role: 'manager', color: '#7c3aed', title: 'Audit Manager' },
      { id: 'usr_sushil', username: 'sushil', name: 'Sushil', email: 'sushil@auditflow.io', pass: 'emp123', role: 'employee', color: '#2563eb', title: 'Call Auditor' },
      { id: 'usr_teja', username: 'teja', name: 'Teja', email: 'teja@auditflow.io', pass: 'emp123', role: 'employee', color: '#ea580c', title: 'Call Auditor' },
      { id: 'usr_admin', username: 'admin', name: 'Admin', email: 'admin@auditflow.io', pass: 'admin123', role: 'admin', color: '#0891b2', title: 'Super Admin' },
    ]
    for (const u of seedUsers) {
      const hash = await bcrypt.hash(u.pass, 10)
      await query(
        `INSERT INTO users (id, username, name, email, password_hash, role, avatar_color, title)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (username) DO NOTHING`,
        [u.id, u.username, u.name, u.email, hash, u.role, u.color, u.title]
      )
    }
    console.log('[DB] Seeded initial user logins into Neon Postgres.')
  }

  console.log('[DB] Neon Postgres schema ready.')
  return true
}

module.exports = { pool, query, initDatabase }
