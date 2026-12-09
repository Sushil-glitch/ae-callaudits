const ENV = {
  APP_NAME: import.meta.env.VITE_APP_NAME || 'AuditFlow',
  API_URL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  MANAGER_NAME: import.meta.env.VITE_MANAGER_NAME || 'Tejas',
  COMPANY: import.meta.env.VITE_COMPANY_NAME || 'AuditFlow Corp',

  EMPLOYEES: ['Sushil', 'Teja'],

  TIME_SLOTS: [
    { id: 's1', label: '11:00 AM', deadline: '11:15 AM' },
    { id: 's2', label: '2:00 PM',  deadline: '2:15 PM'  },
    { id: 's3', label: '4:45 PM',  deadline: '5:00 PM'  },
    { id: 's4', label: '7:30 PM',  deadline: '7:45 PM'  },
  ],

  SLOT_FIELDS: ['totalCalls', 'answered', 'converted', 'unanswered', 'ignored', 'salesPoints'],

  AVATAR_COLORS: {
    Sushil: '#2563eb',
    Teja: '#f97316',
    Tejas: '#7c3aed',
    Admin: '#0891b2',
  },

  // Demo credentials
  USERS: {
    manager: { username: 'tejas', password: 'manager123', name: 'Tejas', role: 'manager' },
    superadmin: { username: 'admin', password: 'admin123', name: 'Admin', role: 'superadmin' },
    employees: [
      { username: 'sushil', password: 'emp123', name: 'Sushil', role: 'employee' },
      { username: 'teja', password: 'emp123', name: 'Teja', role: 'employee' },
    ]
  }
}

export default ENV
