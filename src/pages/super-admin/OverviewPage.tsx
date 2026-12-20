import { ArrowRight, CircleCheck, FileText } from 'lucide-react'
import { Link } from 'react-router-dom'
import { LazyChart } from '@/components/charts/LazyChart'
import { ChartCard } from '@/components/shared/ChartCard'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { PageHeader } from '@/components/shared/PageHeader'
import { Panel, PanelLink } from '@/components/shared/Panel'
import { PanelSkeleton, MetricStripSkeleton } from '@/components/shared/Skeletons'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useChartData } from '@/hooks/useChartData'
import { useT } from '@/hooks/useT'
import { useActionLabel } from '@/features/activity/ActivityLabel'
import { entityName } from '@/features/activity/utils'
import { useOverview } from '@/features/overview/hooks'
import { RestaurantAvatar } from '@/features/restaurants/RestaurantAvatar'
import { cn } from '@/lib/utils'

const PLAN_COLORS = ['var(--chart-1)', 'var(--chart-2-line)', 'color-mix(in srgb, var(--chart-1) 50%, transparent)', 'color-mix(in srgb, var(--chart-2-line) 50%, transparent)']

/** Order of the page: what needs the operator first, then growth, then the evidence underneath. */
export default function OverviewPage() {
  const { t, formatNumber, formatMoney, formatDate } = useT()
  const { rows, table } = useChartData()
  const actionLabel = useActionLabel()
  const { data, isLoading, isError, refetch } = useOverview()
  const head = <PageHeader title={t('nav.overview')} />

  if (isError) return <>{head}<ErrorState onRetry={() => refetch()} /></>
  if (isLoading || !data) {
    return (
      <>
        {head}
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-20 rounded-xl" />
          <div className="grid gap-4 lg:grid-cols-[2fr_1fr]"><PanelSkeleton chart /><PanelSkeleton rows={4} /></div>
          <MetricStripSkeleton />
        </div>
      </>
    )
  }

  const g = data.restaurantGrowth
  const gain = g.length > 1 ? g[g.length - 1].value - g[0].value : 0
  const plansTotal = data.plansBreakdown.reduce((s, p) => s + p.count, 0)
  const pending = data.pendingApplications
  const suspended = data.restaurants.suspended

  return (
    <>
      {head}
      <div className="space-y-4">
        {/* 1. Attention */}
        <section aria-label={t('d.sa.attention')} className={cn('rise flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5', pending > 0 ? 'border-accent/40 bg-accent/5' : 'bg-card')}>
          <div className="flex min-w-0 items-center gap-3">
            <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', pending > 0 ? 'bg-accent text-accent-foreground' : 'bg-success/10 text-success')}>
              {pending > 0 ? <FileText className="size-5" aria-hidden /> : <CircleCheck className="size-5" aria-hidden />}
            </span>
            <div className="min-w-0">
              <h2 className="text-title">{pending > 0 ? t('d.sa.waitingApps', { n: formatNumber(pending) }) : t('d.sa.allClear')}</h2>
              {suspended > 0 && <p className="text-sm text-muted-foreground">{t('d.sa.suspendedNote', { n: formatNumber(suspended) })}</p>}
            </div>
          </div>
          {pending > 0 && <Link to="/platform/applications" className={cn(buttonVariants(), 'shrink-0 sm:h-9')}>{t('d.sa.reviewNow')}<ArrowRight /></Link>}
        </section>

        {/* 2. Growth + the platform at a glance */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <ChartCard
            title={t('sa.overview.restaurantGrowth')}
            table={table(g, [t('sa.chart.month'), t('sa.chart.restaurants')])}
            headline={
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-figure-lg">{formatNumber(data.restaurants.total)}</span>
                {gain > 0 && <span className="tnum text-sm font-medium text-success">+{formatNumber(gain)}</span>}
              </div>
            }
          >
            <LazyChart kind="area" data={rows(g)} series={[{ key: 'value', label: t('sa.chart.restaurants') }]} format={formatNumber} ariaLabel={t('sa.overview.restaurantGrowth')} />
          </ChartCard>

          <Panel title={t('d.sa.atAGlance')}>
            <dl className="space-y-4">
              <div>
                <dt className="text-label text-muted-foreground">{t('sa.overview.revenueMonth')}</dt>
                <dd className="mt-1 text-figure [overflow-wrap:anywhere]">{formatMoney(data.revenueMonth)}</dd>
                <dd className="text-caption text-muted-foreground">{t('sa.overview.revenueHint')}</dd>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4">
                {[
                  [t('sa.overview.activeRestaurants'), data.restaurants.active],
                  [t('sa.overview.totalUsers'), data.users],
                  [t('sa.overview.totalOrders'), data.totalOrders],
                  [t('sa.overview.suspendedRestaurants'), suspended],
                ].map(([label, v]) => (
                  <div key={label as string} className="min-w-0">
                    <dt className="text-caption text-muted-foreground [overflow-wrap:anywhere]">{label as string}</dt>
                    <dd className="tnum text-xl font-semibold">{formatNumber(v as number)}</dd>
                  </div>
                ))}
              </div>
              {plansTotal > 0 && (
                <div className="border-t pt-4">
                  <dt className="text-label text-muted-foreground">{t('d.sa.plans')}</dt>
                  <dd className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={data.plansBreakdown.map((p) => `${p.name} ${p.count}`).join(', ')}>
                    {data.plansBreakdown.filter((p) => p.count > 0).map((p, i) => <span key={p.name} style={{ flexGrow: p.count, background: PLAN_COLORS[i % PLAN_COLORS.length] }} />)}
                  </dd>
                  <dd className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
                    {data.plansBreakdown.map((p, i) => <span key={p.name} className="inline-flex items-center gap-1.5"><span aria-hidden className="size-2 rounded-full" style={{ background: PLAN_COLORS[i % PLAN_COLORS.length] }} />{p.name} <span className="tnum text-foreground">{formatNumber(p.count)}</span></span>)}
                  </dd>
                </div>
              )}
            </dl>
          </Panel>
        </div>

        {/* 3. Evidence */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <ChartCard title={t('sa.overview.orderGrowth')} table={table(data.ordersMonthly, [t('sa.chart.month'), t('sa.chart.orders')])}>
            <LazyChart kind="bar" data={rows(data.ordersMonthly)} series={[{ key: 'value', label: t('sa.chart.orders') }]} format={formatNumber} ariaLabel={t('sa.overview.orderGrowth')} />
          </ChartCard>
          <Panel title={t('sa.overview.recentRestaurants')} action={<PanelLink to="/platform/restaurants">{t('sa.overview.viewAll')}</PanelLink>} flush>
            {data.recentRestaurants.length === 0 ? (
              <EmptyState compact title={t('sa.restaurants.emptyTitle')} description={t('sa.restaurants.emptyText')} />
            ) : (
              <ul className="divide-y">
                {data.recentRestaurants.map((r) => (
                  <li key={r.id}>
                    <Link to={`/platform/restaurants/${r.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-surface-2 sm:px-5">
                      <RestaurantAvatar restaurant={r} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{r.name}</div>
                        <div className="tnum text-caption text-muted-foreground">{formatDate(r.created_at)}</div>
                      </div>
                      <StatusBadge status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel title={t('sa.overview.recentActivity')} action={<PanelLink to="/platform/activity">{t('sa.overview.viewAll')}</PanelLink>} flush>
          {data.recentActivity.length === 0 ? (
            <EmptyState compact title={t('sa.activity.emptyTitle')} description={t('sa.activity.emptyText')} />
          ) : (
            <ul className="grid divide-y lg:grid-cols-2 lg:divide-y-0 lg:[&>li:nth-child(n+3)]:border-t">
              {data.recentActivity.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{actionLabel(a.action)}{entityName(a) && `: ${entityName(a)}`}</div>
                    <div className="truncate text-muted-foreground">{a.actor_name}</div>
                  </div>
                  <time dateTime={a.created_at} className="tnum shrink-0 text-caption text-muted-foreground">{formatDate(a.created_at, true)}</time>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
