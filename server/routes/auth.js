const express = require('express')
const router = express.Router()

// Demo users (will be replaced with DB later)
const USERS = {
  tejas: { password: 'manager123', role: 'manager', name: 'Tejas' },
  sushil: { password: 'emp123', role: 'employee', name: 'Sushil' },
  teja: { password: 'emp123', role: 'employee', name: 'Teja' },
  admin: { password: 'admin123', role: 'superadmin', name: 'Admin' },
}

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, password } = req.body

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' })
  }

  const user = USERS[username.toLowerCase()]
  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'Invalid credentials' })
  }

  // For now return user info directly. JWT will be added later.
  res.json({
    success: true,
    user: {
      name: user.name,
      role: user.role,
      username: username.toLowerCase(),
    }
  })
})

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.json({ success: true })
})

module.exports = router
