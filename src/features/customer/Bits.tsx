import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/** Page section: a serif heading with an optional trailing link. */
export function Section({ title, action, children, className = 'mt-16 sm:mt-20' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('reveal', className)}>
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-3xl tracking-tight sm:text-4xl">{title}</h2>
        {action}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  )
}

export const TextLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-(--brand-ink,var(--primary))">
    <span className="underline-offset-4 group-hover:underline">{children}</span>
    <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
  </Link>
)

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="mt-2 space-y-3 py-2" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="space-y-2 rounded-2xl bg-card p-4"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-4 w-3/4" /></div>
      ))}
    </div>
  )
}

export function CardGridSkeleton({ n = 3 }: { n?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl bg-card"><Skeleton className="aspect-[16/9] w-full rounded-none" /><div className="space-y-2 p-4"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-4 w-1/2" /></div></div>
      ))}
    </div>
  )
}

/** Soft pill used for facts. */
export const chip = 'inline-flex min-h-9 items-center gap-2 rounded-full bg-tint px-3.5 text-sm font-medium text-foreground'

/** Page title of the utility pages (cart, checkout, order, profile). */
export const pageTitle = 'text-4xl tracking-tight text-foreground sm:text-5xl'

/** Summary / form surface. */
export const panel = 'rounded-2xl bg-card p-5 sm:p-6'
