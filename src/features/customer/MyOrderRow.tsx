import { Link } from 'react-router-dom'
import { useT } from '@/hooks/useT'
import type { MyOrder } from '@/stores/my-orders'
import { useTrackedOrder } from './hooks'

export function MyOrderRow({ order }: { order: MyOrder }) {
  const { t, formatMoney, formatDate } = useT()
  const q = useTrackedOrder(order)
  return (
    <li className="border-b border-border last:border-b-0">
      <Link to={`/order/${order.orderId}`} className="flex min-h-11 items-baseline justify-between gap-4 rounded-2xl bg-card px-4 py-3 ring-1 ring-foreground/8 transition-colors hover:bg-tint">
        <span className="min-w-0">
          <span className="block font-semibold">{t('c.profile.orderLine', { n: order.number, restaurant: q.data?.restaurant_name ?? order.slug })}</span>
          <span className="tnum block text-sm text-muted-foreground">{formatDate(order.createdAt, true)}{q.data && ` · ${formatMoney(q.data.total)}`}</span>
        </span>
        <span className="shrink-0 text-sm font-medium">{q.data ? t(`o.status.${q.data.status}`) : q.isError ? t('c.profile.unknownStatus') : '…'}</span>
      </Link>
    </li>
  )
}
