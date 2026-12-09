export default function EmptyState({ title = 'Nothing here yet', description = '', action = null }) {
  return (
    <div className="empty-state big">
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true" style={{ margin: '0 auto 10px', display: 'block' }}>
        <rect x="10" y="14" width="44" height="36" rx="8" stroke="var(--border)" strokeWidth="2.5" fill="var(--surface-subtle)" />
        <path d="M20 28H44M20 36H34" stroke="var(--primary)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <h3>{title}</h3>
      {description && <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, marginTop: 4 }}>{description}</p>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  )
}
