# AuditFlow — Call Audit Management System

A React + Express application for managing daily call audits across teams.

## Quick Start

```bash
# Install frontend dependencies
npm install

# Install backend dependencies
cd server && npm install && cd ..

# Run both frontend + backend
npm run dev:all
```

Frontend: http://localhost:3000  
Backend: http://localhost:5000

## Demo Credentials

| Role | Username | Password |
|------|----------|----------|
| Manager | tejas | manager123 |
| Employee | sushil | emp123 |
| Employee | teja | emp123 |
| Super Admin | admin | admin123 |

## Features

- **Employee Dashboard**: Submit audit data for 4 daily time slots, track follow-ups
- **Manager Dashboard**: Overview, team detail, follow-ups tracking, missed slot approvals
- **Super Admin**: Escalation center for underperforming employees
- **Quick Login**: One-click demo login cards
- **Seed Data**: Pre-loaded demo data for presentations

## Tech Stack

- React 18 + Vite
- React Router v6
- Context API (Auth, Data, Toast)
- Lucide React icons
- Express.js backend
- localStorage persistence

## Project Structure

```
AuditFlow-React/
├── src/
│   ├── components/     # Reusable UI components
│   ├── pages/          # Dashboard pages
│   ├── context/        # Auth, Data, Toast providers
│   ├── config/         # Environment config
│   ├── data/           # Seed/demo data
│   └── utils/          # Helper functions
├── server/
│   ├── routes/         # Express API routes
│   └── index.js        # Server entry
└── public/
```
