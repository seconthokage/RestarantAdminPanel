import { useNavigate, useSearchParams } from 'react-router-dom'
import { LazyChart } from '@/components/charts/LazyChart'
import { ChartCard } from '@/components/shared/ChartCard'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { Donut } from '@/components/shared/Donut'
import { ErrorState } from '@/components/shared/ErrorState'
import { PageHeader } from '@/components/shared/PageHeader'
import { Panel } from '@/components/shared/Panel'
import { parseRange, RangeTabs } from '@/components/shared/RangeTabs'
import { PanelSkeleton } from '@/components/shared/Skeletons'
import { useChartData } from '@/hooks/useChartData'
import { useT } from '@/hooks/useT'
import { usePlatformAnalytics } from '@/features/analytics/hooks'
import type { PlatformAnalytics } from '@/services/types'

const STATUS_COLORS = { active: 'var(--success)', pending: 'var(--info)', suspended: 'var(--destructive)', rejected: 'var(--muted-foreground)' } as const

type Top = PlatformAnalytics['topRestaurants'][number]

export default function AnalyticsPage() {
  const { t, formatNumber, formatMoney } = useT()
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const range = parseRange(sp.get('range'))
  const { rows, table } = useChartData()
  const { data, isError, refetch } = usePlatformAnalytics(range)

  const types = (data?.ordersByType ?? []).map((o, i) => ({ label: t(`sa.analytics.${o.type}`), value: o.count, color: i === 0 ? 'var(--chart-1)' : 'var(--chart-2-line)' }))
  const typesTotal = types.reduce((n, o) => n + o.value, 0)
  const statusMax = Math.max(1, ...(data?.restaurantsByStatus ?? []).map((r) => r.count))

  const columns: Column<Top>[] = [
    { key: 'name', header: t('common.restaurant'), cell: (r) => (
      <div className="flex min-w-0 items-center gap-3">
        <span className="tnum w-6 shrink-0 text-caption text-muted-foreground">{(data?.topRestaurants.indexOf(r) ?? 0) + 1}</span>
        <span className="truncate font-semibold">{r.name}</span>
      </div>
    ) },
    { key: 'orders', header: t('sa.restaurants.colOrders'), className: 'tnum text-right', cell: (r) => <span className="tnum font-semibold">{formatNumber(r.orders)}</span> },
    { key: 'gmv', header: t('sa.analytics.gmv'), className: 'tnum text-right', cell: (r) => <span className="tnum">{formatMoney(r.revenue)}</span> },
  ]

  return (
    <>
      <PageHeader title={t('nav.analytics')} actions={<RangeTabs value={range} onChange={(r) => setSp(r === '30d' ? {} : { range: r }, { replace: true })} />} />
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data ? (
        <div className="space-y-4" aria-busy="true">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"><PanelSkeleton chart /><PanelSkeleton rows={4} /></div>
          <PanelSkeleton rows={6} />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <ChartCard
              title={t('sa.analytics.ordersOverTime')}
              table={table(data.ordersSeries, [t('sa.chart.date'), t('sa.chart.orders')])}
              headline={<span className="text-figure-lg">{formatNumber(data.ordersSeries.reduce((n, p) => n + p.value, 0))}</span>}
            >
              <LazyChart kind="bar" data={rows(data.ordersSeries)} series={[{ key: 'value', label: t('sa.chart.orders') }]} format={formatNumber} ariaLabel={t('sa.analytics.ordersOverTime')} />
            </ChartCard>

            <div className="grid content-start gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <Panel title={t('sa.analytics.byType')}>
                <div className="flex flex-wrap items-center justify-center gap-5">
                  <Donut ariaLabel={types.map((o) => `${o.label}: ${o.value}`).join(', ')} center={`${Math.round(((types[0]?.value ?? 0) / Math.max(1, typesTotal)) * 100)}%`} caption={types[0]?.label} parts={types} />
                  <ul className="space-y-2 text-sm">
                    {types.map((o) => (
                      <li key={o.label} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full" style={{ background: o.color }} />{o.label}<span className="tnum font-semibold">{formatNumber(o.value)}</span></li>
                    ))}
                  </ul>
                </div>
              </Panel>
              <Panel title={t('sa.analytics.byStatus')}>
                <ul className="space-y-3">
                  {data.restaurantsByStatus.map((r) => (
                    <li key={r.status}>
                      <div className="flex justify-between gap-3 text-sm"><span>{t(`status.${r.status}`)}</span><span className="tnum font-semibold">{formatNumber(r.count)}</span></div>
                      <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full" style={{ width: `${(r.count / statusMax) * 100}%`, background: STATUS_COLORS[r.status] }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
          </div>

          <section>
            <h2 className="mb-3 text-title">{t('sa.analytics.top')}</h2>
            <DataTable
              columns={columns} rows={data.topRestaurants} rowKey={(r) => r.restaurant_id} isLoading={false} isError={false} onRetry={() => refetch()}
              onRowClick={(r) => nav(`/platform/restaurants/${r.restaurant_id}`)} rowLabel={(r) => r.name}
              filtered={false} onClearFilters={() => undefined}
              emptyTitle={t('sa.analytics.topEmptyTitle')} emptyDescription={t('sa.analytics.topEmptyText')}
            />
          </section>
        </div>
      )}
    </>
  )
}
