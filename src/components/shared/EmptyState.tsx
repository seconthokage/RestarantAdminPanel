import type { LucideIcon } from 'lucide-react'
import { Inbox } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Empty list or filter result: an icon on a quiet disc, a one-line cause and the next action. `compact` for use inside a Panel. */
export function EmptyState({ icon: Icon = Inbox, title, description, action, compact }: { icon?: LucideIcon; title: string; description?: string; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={cn('rise flex flex-col items-center justify-center rounded-xl text-center', compact ? 'px-4 py-8' : 'border border-dashed px-6 py-16')}>
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground ring-8 ring-muted/40">
        <Icon className="size-5" aria-hidden />
      </div>
      <h2 className="text-title">{title}</h2>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
