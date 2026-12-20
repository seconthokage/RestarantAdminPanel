export interface DonutPart { label: string; value: number; color: string }

/** Two-to-four slice ring with the main figure in the middle. Pure SVG; the legend lives beside it (never colour only). */
export function Donut({ parts, center, caption, ariaLabel }: { parts: DonutPart[]; center: string; caption?: string; ariaLabel: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  const r = 42
  const c = 2 * Math.PI * r
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((sum, p) => sum + p.value, 0))
  return (
    <div className="relative size-40 shrink-0" role="img" aria-label={ariaLabel}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--muted)" strokeWidth="11" />
        {total > 0 && parts.map((p, i) => {
          const len = (p.value / total) * c
          return <circle key={p.label} cx="50" cy="50" r={r} fill="none" stroke={p.color} strokeWidth="11" strokeDasharray={`${Math.max(len - 1.5, 0)} ${c}`} strokeDashoffset={-(starts[i] / total) * c} />
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-figure">{center}</span>
        {caption && <span className="text-caption text-muted-foreground">{caption}</span>}
      </div>
    </div>
  )
}
