import type { CSSProperties } from 'react'

/** Chart colours come from the active theme tokens (dark, restaurant dark, admin light), never from literals. */
export const chartTheme = {
  series: 'var(--chart-1)',
  seriesAlt: 'var(--chart-2-line)',
  dim: 'var(--chart-dim)',
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)',
  card: 'var(--card)',
  strokeWidth: 2,
  tooltip: {
    contentStyle: {
      background: 'var(--popover)',
      border: '1px solid var(--border)',
      borderRadius: 10,
      color: 'var(--popover-foreground)',
      fontSize: 12,
      padding: '8px 10px',
      boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
    } satisfies CSSProperties,
    labelStyle: { color: 'var(--chart-axis)', marginBottom: 2 } satisfies CSSProperties,
    itemStyle: { color: 'var(--popover-foreground)' } satisfies CSSProperties,
    cursor: { stroke: 'var(--chart-cursor)', strokeDasharray: '3 3' },
  },
  axisProps: { stroke: 'var(--chart-axis)', fontSize: 12, tickLine: false, axisLine: false },
} as const
