import type { LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function StatCard({ label, value, delta, tone = 'muted', icon: Icon, className }: { label: string; value: string; delta?: string; tone?: 'muted' | 'success' | 'destructive'; icon?: LucideIcon; className?: string }) {
  return (
    <Card size="sm" className={cn('gap-1.5 px-4', className)}>
      <div className="flex items-center justify-between gap-2 text-label text-muted-foreground">
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
        {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
      </div>
      <div className="text-figure [overflow-wrap:anywhere]">{value}</div>
      {delta && <div className={cn('tnum text-caption', tone === 'success' && 'text-success', tone === 'destructive' && 'text-destructive', tone === 'muted' && 'text-muted-foreground')}>{delta}</div>}
    </Card>
  )
}

export interface Metric { label: string; value: string; hint?: string; tone?: 'default' | 'accent' | 'success' | 'danger' }

/** Several figures in ONE bordered strip with hairline dividers: reads as a summary line, not as a row of cards. */
export function MetricStrip({ items, label }: { items: Metric[]; label?: string }) {
  return (
    <dl aria-label={label} className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
      {items.map((m, i) => (
        <div key={m.label} className="rise min-w-0 bg-card px-4 py-3.5" style={{ '--i': i } as React.CSSProperties}>
          <dt className="text-label text-muted-foreground [overflow-wrap:anywhere]">{m.label}</dt>
          <dd className={cn('mt-1 text-figure', m.tone === 'accent' && 'text-primary-text', m.tone === 'success' && 'text-success', m.tone === 'danger' && 'text-destructive')}>{m.value}</dd>
          {m.hint && <dd className="mt-0.5 text-caption text-muted-foreground [overflow-wrap:anywhere]">{m.hint}</dd>}
        </div>
      ))}
    </dl>
  )
}
