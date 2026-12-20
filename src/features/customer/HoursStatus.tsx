import { CircleCheck, CircleX } from 'lucide-react'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { PublicHoursToday } from '@/services/types'

/** Open/closed with icon AND text (never color alone). */
export function HoursStatus({ isOpen, today, className }: { isOpen: boolean; today: PublicHoursToday; className?: string }) {
  const { t } = useT()
  const Icon = isOpen ? CircleCheck : CircleX
  const text = isOpen ? t('c.status.openUntil', { time: today.close }) : t('c.status.closed')
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', isOpen ? 'text-success' : 'text-muted-foreground', className)}>
      <Icon className="size-4 shrink-0" aria-hidden />
      {text}
    </span>
  )
}

export function todayHoursText(t: ReturnType<typeof useT>['t'], h: PublicHoursToday) {
  return h.closed ? t('c.status.closedToday') : t('c.status.hoursToday', { open: h.open, close: h.close })
}
