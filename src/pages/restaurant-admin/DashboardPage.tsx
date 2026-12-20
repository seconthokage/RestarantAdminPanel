import { ArrowRight, Table2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LazyChart } from '@/components/charts/LazyChart'
import { ChartCard } from '@/components/shared/ChartCard'
import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'
import { Panel } from '@/components/shared/Panel'
import { PanelSkeleton, MetricStripSkeleton } from '@/components/shared/Skeletons'
import { QueryError } from '@/components/shared/QueryError'
import { buttonVariants } from '@/components/ui/button'
import { useChartData } from '@/hooks/useChartData'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { useOrderCounts } from '@/features/orders/hooks'
import { useDashboard } from '@/features/restaurant/hooks'
import { OrderStatusBadge } from '@/features/restaurant/OrderStatusBadge'
import { ProductThumb } from '@/features/restaurant/ProductThumb'
import type { OrderStatus } from '@/types/db'

const ACTIVE: OrderStatus[] = ['new', 'accepted', 'preparing', 'ready']

/** The shift right now comes first (what needs hands), the revenue history after it. */
export default function DashboardPage() {
  const { t, formatMoney, formatNumber, formatDate } = useT()
  const { rows, table } = useChartData()
  const { data, isLoading, error, refetch } = useDashboard()
  const counts = useOrderCounts().data
  const live = <span className="inline-flex items-center gap-2 text-label text-muted-foreground"><span className="live-dot" aria-hidden />{t('d.live')}</span>
  const head = <PageHeader title={t('rnav.dashboard')} meta={live} />

  if (error) return <>{head}<QueryError error={error} onRetry={() => refetch()} /></>
  if (isLoading || !data) {
    return (
      <>
        {head}
        <div className="space-y-4" aria-busy="true">
          <MetricStripSkeleton n={4} />
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]"><PanelSkeleton rows={5} /><PanelSkeleton rows={3} /></div>
          <PanelSkeleton chart />
        </div>
      </>
    )
  }
  const { today } = data
  const queue = (counts?.new ?? 0) + (counts?.accepted ?? 0)
  const cooking = counts?.preparing ?? today.preparing
  const ready = counts?.ready ?? 0
  const active = data.recent.filter((o) => ACTIVE.includes(o.status))
  const segments = [
    { key: 'queue', label: t('d.shift.queue'), value: queue, tone: queue > 0 ? 'text-primary-text' : '' },
    { key: 'cooking', label: t('d.shift.cooking'), value: cooking, tone: '' },
    { key: 'ready', label: t('o.status.ready'), value: ready, tone: ready > 0 ? 'text-success' : '' },
    { key: 'done', label: t('d.shift.done'), value: today.completed, tone: '' },
  ]
  const { occupied, total } = data.tables

  return (
    <>
      {head}
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Panel
            title={t('d.shift.activeOrders')}
            action={<Link to="/dashboard/orders" className={buttonVariants({ size: 'sm' })}>{t('d.shift.openOrders')}<ArrowRight /></Link>}
            flush
          >
            <dl className="grid grid-cols-2 gap-px border-y bg-border sm:grid-cols-4">
              {segments.map((s, i) => (
                <div key={s.key} className="rise bg-card px-4 py-4 sm:px-5" style={{ '--i': i } as React.CSSProperties}>
                  <dt className="text-label text-muted-foreground">{s.label}</dt>
                  <dd className={cn('mt-1 text-figure-lg', s.tone)}>{formatNumber(s.value)}</dd>
                </div>
              ))}
            </dl>
            {active.length === 0 ? (
              <EmptyState compact title={t('d.shift.nothingActive')} description={t('d.shift.nothingActiveText')} />
            ) : (
              <ul className="divide-y">
                {active.map((o) => (
                  <li key={o.id}>
                    <Link to={`/dashboard/orders?open=${o.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-surface-2 sm:px-5">
                      <span className="tnum w-14 shrink-0 font-semibold text-primary-text">#{o.number}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{t(`r.dash.orderType.${o.type}`)} · {formatDate(o.created_at, true)}</span>
                      <OrderStatusBadge status={o.status} className="hidden sm:inline-flex" />
                      <span className="tnum w-28 shrink-0 text-right text-sm font-semibold">{formatMoney(o.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <div className="grid content-start gap-4">
            {today.revenue !== null && (
              <Panel title={t('d.shift.revenueToday')}>
                <div className="text-figure-lg [overflow-wrap:anywhere]">{formatMoney(today.revenue)}</div>
                <p className="mt-1 text-sm text-muted-foreground tnum">{t('r.dash.ordersToday')}: {formatNumber(today.orders)}</p>
              </Panel>
            )}
            <Panel title={t('d.shift.tables')} action={<Link to="/dashboard/tables" className="text-label text-primary-text hover:underline"><Table2 className="mr-1 inline size-4" aria-hidden />{t('rnav.tables')}</Link>}>
              <p className="tnum text-sm text-muted-foreground">{t('d.shift.tablesBusy', { occupied, total })}</p>
              <ul className="mt-3 grid grid-cols-6 gap-1.5" aria-hidden>
                {Array.from({ length: Math.min(total, 24) }, (_, i) => (
                  <li key={i} className={cn('h-6 rounded-md border', i < occupied ? 'border-transparent bg-accent' : 'bg-sunken')} />
                ))}
              </ul>
            </Panel>
            <Panel title={t('r.dash.popular')} flush>
            {data.popular.length === 0 ? (
              <EmptyState compact title={t('r.dash.popularEmpty')} description={t('r.dash.popularEmptyText')} />
            ) : (
              <ul className="divide-y">
                {data.popular.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                    <ProductThumb url={p.image_url} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{p.name}</div>
                      <div className="truncate text-caption text-muted-foreground">{p.category_name}</div>
                    </div>
                    <div className="tnum text-sm font-semibold">{formatMoney(p.price)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          </div>
        </div>

        {data.revenueSeries && (
          <ChartCard title={t('r.dash.revenue14')} table={table(data.revenueSeries, [t('r.dash.colDate'), t('r.dash.revenueLabel')], formatMoney)}>
            <LazyChart kind="area" dots data={rows(data.revenueSeries)} series={[{ key: 'value', label: t('r.dash.revenueLabel') }]} format={formatMoney} ariaLabel={t('r.dash.revenue14')} />
          </ChartCard>
        )}
      </div>
    </>
  )
}
