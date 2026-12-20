import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/** Skeletons shaped like what replaces them, so the page does not jump when data arrives. */
export function MetricStripSkeleton({ n = 4 }: { n?: number }) {
  return (
    <div aria-hidden className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
      {Array.from({ length: n }, (_, i) => <div key={i} className="space-y-2 bg-card px-4 py-3.5"><Skeleton className="h-3.5 w-20" /><Skeleton className="h-8 w-24" /></div>)}
    </div>
  )
}
export function PanelSkeleton({ className, rows = 5, chart }: { className?: string; rows?: number; chart?: boolean }) {
  return (
    <Card aria-hidden className={cn('gap-4 px-5', className)}>
      <Skeleton className="h-5 w-40" />
      {chart ? <Skeleton className="h-52 w-full" /> : Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3"><Skeleton className="size-9 shrink-0 rounded-lg" /><div className="flex-1 space-y-1.5"><Skeleton className="h-3.5 w-2/3" /><Skeleton className="h-3 w-1/3" /></div><Skeleton className="h-4 w-16" /></div>
      ))}
    </Card>
  )
}
export function PageSkeleton2({ children }: { children?: React.ReactNode }) {
  return <div aria-busy="true" className="space-y-4">{children}</div>
}
