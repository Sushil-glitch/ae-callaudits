# AuditFlow — Enterprise Call Audit Management

Full-stack React + Vite (`frontend/`) and Node.js + Express + Prisma + Neon PostgreSQL (`backend/`) application.

## Local Development

### 1. Backend (`backend/`)
```bash
cd backend
cp .env.example .env
# Set DATABASE_URL, DIRECT_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, FRONTEND_URL
npm install
npx prisma migrate dev
npx prisma db seed
npm run dev
```

### 2. Frontend (`frontend/`)
```bash
cd frontend
npm install
npm run dev
```

### 3. Run Tests & Builds
```bash
# Backend integration & unit tests
cd backend && npm test

# Frontend production build
cd frontend && npm run build
```

## Deployment

### Backend on Render
1. Connect this GitHub repository to Render (Blueprint `render.yaml` or Web Service with Root Directory `backend`).
2. Build Command: `npm install && npx prisma generate && npx prisma migrate deploy`
3. Start Command: `npm start`
4. Set environment variables: `DATABASE_URL`, `DIRECT_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_URL=https://<your-vercel-app>.vercel.app`, `TZ=Asia/Kolkata`.
5. Health / Readiness endpoints: `/api/v1/health`, `/api/v1/ready`.

### Frontend on Vercel
1. Import repository in Vercel with Root Directory `frontend`.
2. Framework Preset: `Vite` (Build Command `npm run build`, Output Directory `dist`).
3. Set Environment Variable: `VITE_API_URL=https://<your-render-service>.onrender.com/api/v1`.
4. `frontend/vercel.json` handles SPA client-side routing rewrites.

### Database Backup & Recovery (Neon)
- Neon provides point-in-time recovery (PITR) and instant copy-on-write branches.
- Always use `DIRECT_URL` (non-pooler) for `npx prisma migrate deploy` and `pg_dump`.
