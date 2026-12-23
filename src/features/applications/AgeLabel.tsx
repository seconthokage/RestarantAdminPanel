import { useState } from 'react'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'

const DAY = 86_400_000
/** A pending request this old (in days) is flagged as overdue. */
const LATE_AFTER = 3

/** How long a request has been waiting; turns amber once it is overdue. */
export function AgeLabel({ since, className }: { since: string; className?: string }) {
  const { t, formatNumber } = useT()
  const [now] = useState(() => Date.now())
  const days = Math.max(0, Math.floor((now - Date.parse(since)) / DAY))
  return (
    <span className={cn('tnum shrink-0 text-caption', days >= LATE_AFTER ? 'font-semibold text-warning' : 'text-muted-foreground', className)}>
      {days === 0 ? t('ds.apps.fresh') : t('ds.apps.daysAgo', { n: formatNumber(days) })}
    </span>
  )
}
