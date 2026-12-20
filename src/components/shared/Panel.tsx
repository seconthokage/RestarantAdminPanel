import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/** The one surface for grouped content: title row (+ optional action link/control), then content. `flush` removes content padding for lists and tables. */
export function Panel({ title, description, action, children, flush, className, as: Tag = 'h2' }: {
  title?: string; description?: string; action?: ReactNode; children: ReactNode; flush?: boolean; className?: string; as?: 'h2' | 'h3'
}) {
  return (
    <Card className={cn('gap-0 py-0', className)}>
      {(title || action) && (
        <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {title && <Tag className="text-title">{title}</Tag>}
            {description && <p className="text-caption text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn(flush ? '' : 'px-4 pb-4 sm:px-5 sm:pb-5', !title && !action && !flush && 'pt-4 sm:pt-5')}>{children}</div>
    </Card>
  )
}

/** Quiet "see all" link used in Panel headers. */
export function PanelLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="inline-flex min-h-8 items-center text-label text-primary-text underline-offset-4 hover:underline">{children}</Link>
}
