# AuditFlow Design System (`DESIGN.md`)

## Direction
**"Calm, confident, data-forward."** Generous whitespace, restrained colour, 1px hairline borders over heavy shadows, and `tabular-nums` on all numeric metrics.

## Color Tokens (`src/index.css`)
- **Brand Primary (`--blue-50` .. `--blue-950`)**: `#2563EB` (`--blue-600`) paired with Indigo `#6366F1` (`--indigo-500`) for primary gradients and highlights.
- **Semantic**:
  - Success: `#16A34A` (`10%` tint bg, `20%` border)
  - Warning: `#F59E0B` (`10%` tint bg, `20%` border)
  - Error: `#DC2626` (`10%` tint bg, `20%` border)
  - Info: `#0EA5E9` (`10%` tint bg, `20%` border)
- **Light Surfaces**: `--bg: #F8FAFC`, `--surface: #FFFFFF`, `--surface-subtle: #F1F5F9`, `--text: #0F172A`, `--text-secondary: #475569`, `--text-muted: #94A3B8`.
- **Dark Surfaces (`[data-theme="dark"]`)**: `--bg: #0B1220`, `--surface: #111A2E`, `--surface-raised: #172036`, `--text: #F1F5F9`, `--text-secondary: #94A3B8`, `--text-muted: #64748B`.

## Typography & Layout
- **Font**: `Manrope` (`12 / 13 / 14 / 16 / 20 / 24 / 32 / 44`), `-0.02em` heading tracking, `1.5–1.6` body line-height.
- **Numbers**: `.tabular` / `font-variant-numeric: tabular-nums` on all KPIs, tables, charts, and timers.
- **Radius**: `8px` (inputs/buttons), `12px` (cards), `16px` (modals/hero).
- **Spacing**: 4px base grid.

## Key Reusable Components
- `Layout.jsx`: Collapsible icon-rail sidebar, `Cmd/Ctrl+K` command palette, notification popover, theme toggle, and mobile Employee bottom tab bar.
- `MetricCard.jsx`: Icon chip, animated count-up tabular value, delta pill (`↑`/`↓`), and 7-point SVG sparkline.
- `charts/Charts.jsx`: `BarChart`, `AreaLineChart`, `DonutChart`, `ProgressRing`, and `SegmentedControl` (Today / Week / Month / Custom) with interactive tooltips and color-blind safe palette (`#2563EB`, `#6366F1`, `#0D9488`, `#F59E0B`, `#E11D48`).
- `Drawer.jsx` & `Modal.jsx`: Backdrop blur, `Esc` to close, focus-friendly layout.
- `EmptyState.jsx` & `Skeleton.jsx`: Inline SVG illustrations and shimmer loading states.
