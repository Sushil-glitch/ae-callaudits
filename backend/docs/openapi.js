const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'AuditFlow Enterprise API',
    version: '1.0.0',
    description: 'Versioned REST API for AuditFlow Call Audit Management, RBAC, Workbook Sync, and Automation.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': { get: { summary: 'Liveness check', security: [], responses: { 200: { description: 'OK' } } } },
    '/ready': { get: { summary: 'Readiness & Neon DB check', security: [], responses: { 200: { description: 'Database connected' } } } },
    '/auth/login': { post: { summary: 'Login with username/email and password', security: [], responses: { 200: { description: 'Access token + refresh cookie' } } } },
    '/auth/refresh': { post: { summary: 'Rotate refresh token and issue access token', security: [], responses: { 200: { description: 'New access token' } } } },
    '/auth/logout': { post: { summary: 'Revoke refresh session and clear cookie', responses: { 200: { description: 'Logged out' } } } },
    '/auth/register': { post: { summary: 'Invite-based employee/manager registration', security: [], responses: { 201: { description: 'User created' } } } },
    '/users': { get: { summary: 'List scoped users' }, post: { summary: 'Create user (SUPER_ADMIN)' } },
    '/teams': { get: { summary: 'List scoped teams' }, post: { summary: 'Create team (SUPER_ADMIN)' } },
    '/audit-slots': { get: { summary: 'List IST audit slots with availability' } },
    '/audits': { get: { summary: 'List scoped audit submissions' } },
    '/audits/submit': { post: { summary: 'Submit daily slot metrics (duplicate-protected)' } },
    '/audits/miss': { post: { summary: 'Report missed audit slot' } },
    '/audits/correction': { post: { summary: 'Request audit correction' } },
    '/approvals': { get: { summary: 'List pending approval requests' } },
    '/approvals/{id}/review': { post: { summary: 'Approve or reject missed/correction request' } },
    '/followups': { get: { summary: 'List follow-ups' }, post: { summary: 'Create follow-up' } },
    '/tasks': { get: { summary: 'List tasks' }, post: { summary: 'Assign task (MANAGER/SUPER_ADMIN)' } },
    '/escalations': { get: { summary: 'List escalations' }, post: { summary: 'Create escalation' } },
    '/performance': { get: { summary: 'Daily performance KPI totals' } },
    '/analytics': { get: { summary: 'Date-range analytics' } },
    '/reports/export': { get: { summary: 'Export sanitized CSV or XLSX report' } },
    '/files/presign-upload': { post: { summary: 'Create attachment metadata & S3 presigned upload URL' } },
    '/workbook': { get: { summary: 'Workbook sync status, mappings, and outbox logs' } },
    '/workbook/resync': { post: { summary: 'Trigger manual outbox resynchronization' } },
    '/automation': { get: { summary: 'List persistent automation rules & job history' } },
  },
}

module.exports = openApiSpec
