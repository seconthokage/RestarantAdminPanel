import { Link, useParams } from 'react-router-dom'
import { ErrorState } from '@/components/shared/ErrorState'
import { buttonVariants } from '@/components/ui/button'
import { ListSkeleton, pageTitle, panel } from '@/features/customer/Bits'
import { DishLine } from '@/features/customer/DishLine'
import { useDocTitle, useTrackedOrder } from '@/features/customer/hooks'
import { OrderSteps } from '@/features/customer/OrderSteps'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { RuleError } from '@/services/errors'
import { useMyOrders } from '@/stores/my-orders'

function Message({ title, text, to, label }: { title: string; text: string; to: string; label: string }) {
  return (
    <div className="py-12">
      <h1 className={pageTitle}>{title}</h1>
      <p className="mt-2 max-w-md text-muted-foreground">{text}</p>
      <Link to={to} className={cn(buttonVariants(), 'mt-6 h-11 px-5 text-base')}>{label}</Link>
    </div>
  )
}

export default function OrderPage() {
  const { t, formatMoney, formatDate } = useT()
  const { orderId = '' } = useParams()
  const mine = useMyOrders((s) => s.orders.find((o) => o.orderId === orderId))
  const q = useTrackedOrder(mine)
  useDocTitle(mine ? t('c.order.title', { n: mine.number }) : t('c.order.noTokenTitle'))

  if (!mine) return <Message title={t('c.order.noTokenTitle')} text={t('c.order.noTokenText')} to="/profile" label={t('c.nav.profile')} />
  if (q.isPending) return <ListSkeleton rows={5} />
  if (q.isError) {
    if (q.error instanceof RuleError) return <Message title={t('c.order.notFound')} text={t('c.order.noTokenText')} to="/restaurants" label={t('c.nav.restaurants')} />
    return <ErrorState message={t('c.order.loadError')} onRetry={() => void q.refetch()} />
  }
  const o = q.data
  const cancelled = o.status === 'cancelled'

  return (
    <div>
      <h1 className={pageTitle}>{t('c.order.title', { n: o.number })}</h1>
      <p className="mt-1 text-muted-foreground">
        <Link to={`/r/${mine.slug}`} className="font-semibold text-foreground underline underline-offset-4">{o.restaurant_name}</Link>
        {' · '}{t(`o.type.${o.type}`)} · <span className="tnum">{formatDate(o.created_at, true)}</span>
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 lg:items-start">
      <div>
      <div className={panel} aria-live="polite">
        {cancelled ? (
          <div role="alert" className="rounded-2xl border border-destructive/40 bg-card p-4">
            <p className="font-bold text-destructive">{t('c.order.cancelled')}</p>
            <p className="mt-1 text-sm">{o.cancel_reason ? t('c.order.reason', { reason: o.cancel_reason }) : t('c.order.noReason')}</p>
          </div>
        ) : <OrderSteps type={o.type} status={o.status} history={o.history} />}
      </div>
      {!cancelled && o.status !== 'completed' && <p className="mt-2 text-sm text-muted-foreground">{t('c.order.live')}</p>}

      </div>

      <section aria-labelledby="order-items">
        <h2 id="order-items" className="mb-3 text-2xl tracking-tight">{t('c.order.items')}</h2>
        <ul className="space-y-3">
          {o.items.map((i, idx) => <DishLine key={idx} name={`${i.quantity} × ${i.name}`} price={i.unit_price * i.quantity} />)}
        </ul>
        <dl className={cn(panel, 'mt-3 space-y-1')}>
          <div className="flex justify-between text-sm"><dt>{t('c.order.subtotal')}</dt><dd className="tnum">{formatMoney(o.subtotal)}</dd></div>
          {o.discount > 0 && <div className="flex justify-between text-sm"><dt>{t('c.cart.discount')}</dt><dd className="tnum">−{formatMoney(o.discount)}</dd></div>}
          {o.delivery_fee > 0 && <div className="flex justify-between text-sm"><dt>{t('c.order.deliveryFee')}</dt><dd className="tnum">{formatMoney(o.delivery_fee)}</dd></div>}
          <div className="flex justify-between text-lg font-bold"><dt>{t('c.order.total')}</dt><dd className="tnum">{formatMoney(o.total)}</dd></div>
        </dl>
        <p className="mt-3 text-sm text-muted-foreground">{t('c.order.payNote')}</p>
      </section>
      </div>
      <Link to={`/r/${mine.slug}`} className={cn(buttonVariants({ variant: 'outline' }), 'mt-6 h-11 px-5 text-base')}>{t('c.order.again')}</Link>
    </div>
  )
}
