import { Check } from 'lucide-react'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { OrderStatus, OrderType } from '@/types/db'

export const stepsFor = (type: OrderType): OrderStatus[] =>
  type === 'dine_in' ? ['new', 'accepted', 'preparing', 'ready', 'served', 'completed'] : ['new', 'accepted', 'preparing', 'ready', 'completed']

export function OrderSteps({ type, status, history }: { type: OrderType; status: OrderStatus; history: { status: OrderStatus; at: string }[] }) {
  const { t, locale } = useT()
  const steps = stepsFor(type)
  const index = steps.indexOf(status)
  const time = (s: OrderStatus) => {
    const h = history.find((x) => x.status === s)
    return h ? new Date(h.at).toLocaleTimeString(locale === 'uz' ? 'uz-UZ' : 'ru-RU', { hour: '2-digit', minute: '2-digit' }) : null
  }
  return (
    <ol aria-label={t('c.order.steps')} className="space-y-1">
      {steps.map((s, i) => {
        const done = i < index || status === 'completed'
        const current = i === index && status !== 'completed'
        return (
          <li key={s} aria-current={current ? 'step' : undefined} className={cn('flex min-h-11 items-center gap-3 border-b border-border py-2 last:border-b-0', !done && !current && 'text-muted-foreground')}>
            <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold', done && 'border-primary bg-primary text-primary-foreground', current && 'border-primary')} aria-hidden>
              {done ? <Check className="size-4" /> : i + 1}
            </span>
            <span className={cn('flex-1', current && 'font-semibold')}>{t(`o.status.${s}`)}</span>
            {current && <span className="text-sm text-muted-foreground">{t('c.order.current')}</span>}
            {done && <span className="sr-only">{t('c.order.done')}</span>}
            <span className="tnum text-sm text-muted-foreground">{time(s)}</span>
          </li>
        )
      })}
    </ol>
  )
}
