import { LazyChart } from '@/components/charts/LazyChart'
import { ChartCard } from '@/components/shared/ChartCard'
import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { Donut } from '@/components/shared/Donut'
import { Panel } from '@/components/shared/Panel'
import { PanelSkeleton } from '@/components/shared/Skeletons'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useChartData } from '@/hooks/useChartData'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { useReport } from '@/features/restaurant/hooks'
import { isDemoMode } from '@/services/mode'
import type { ReportRange } from '@/services/types'

const RANGES: ReportRange[] = ['7d', '30d', '90d']

export default function ReportsPage() {
  const { t, formatMoney, formatNumber } = useT()
  const { rows, table } = useChartData()
  const { values, set } = useListParams({ range: '30d' })
  const range = (RANGES as string[]).includes(values.range) ? (values.range as ReportRange) : '30d'
  const { data, isLoading, error, refetch } = useReport(range)

  const head = (
    <PageHeader title={t('rnav.reports')} actions={
      <Tabs value={range} onValueChange={(v) => set({ range: String(v) })}>
        <TabsList>{RANGES.map((r) => <TabsTrigger key={r} value={r}>{t(`r.rep.r${r}`)}</TabsTrigger>)}</TabsList>
      </Tabs>
    } />
  )
  if (error) return <>{head}<QueryError error={error} onRetry={() => refetch()} /></>
  if (isLoading || !data) return <>{head}<div className="space-y-4" aria-busy="true"><PanelSkeleton chart /><div className="grid gap-4 lg:grid-cols-[3fr_2fr]"><PanelSkeleton rows={5} /><PanelSkeleton chart /></div></div></>

  const { dine_in: dine, delivery } = data.typeSplit
  const total = dine.orders + delivery.orders
  const top = data.topDishes
  const topUnits = Math.max(1, ...top.map((d) => d.units))
  const best = top[0]
  return (
    <>
      {head}
      <div className="space-y-4">
        <ChartCard
          title={t('d.rep.headline')}
          headline={
            <div>
              <div className="text-figure-lg [overflow-wrap:anywhere]">{formatMoney(data.revenue)}</div>
              <p className="tnum mt-1 text-sm text-muted-foreground">{t('r.rep.orders')}: {formatNumber(data.orders)} · {t('r.rep.average')}: {formatMoney(data.averageOrder)}</p>
            </div>
          }
          table={table(data.revenueSeries, [t('r.dash.colDate'), t('r.rep.revenue')], formatMoney)}
        >
          <LazyChart kind="area" dots data={rows(data.revenueSeries)} series={[{ key: 'value', label: t('r.rep.revenue') }]} format={formatMoney} ariaLabel={t('r.rep.revenueDaily')} />
        </ChartCard>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title={t('r.rep.topDishes')} description={best ? `${t('d.rep.topShare')}: ${best.name}` : undefined} flush>
            {top.length === 0 ? <EmptyState compact title={t('r.rep.empty')} /> : (
              <ol className="divide-y">
                {top.map((d, i) => (
                  <li key={d.id} className="rise px-4 py-3 sm:px-5" style={{ '--i': i } as React.CSSProperties}>
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-medium"><span className="tnum mr-2 text-primary-text">{i + 1}</span>{d.name}</span>
                      <span className="tnum shrink-0 text-sm font-semibold">{formatMoney(d.revenue)}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out" style={{ width: `${(d.units / topUnits) * 100}%` }} /></div>
                      <span className="tnum w-20 shrink-0 text-right text-caption text-muted-foreground">{t('r.rep.colUnits')}: {formatNumber(d.units)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {isDemoMode && <p className="px-4 pb-4 text-caption text-muted-foreground sm:px-5">{t('r.rep.demoNote')}</p>}
          </Panel>

          <div className="grid content-start gap-4">
            <Panel title={t('r.rep.split')}>
              {total === 0 ? <EmptyState compact title={t('r.rep.empty')} /> : (
                <div className="flex flex-wrap items-center gap-6">
                  <Donut ariaLabel={t('r.rep.split')} center={formatNumber(total)} caption={t('r.rep.orders')}
                    parts={[{ label: t('r.rep.dineIn'), value: dine.orders, color: 'var(--chart-1)' }, { label: t('r.rep.delivery'), value: delivery.orders, color: 'var(--chart-2-line)' }]} />
                  <dl className="min-w-0 flex-1 space-y-3 text-sm">
                    {[[t('r.rep.dineIn'), dine, 'bg-[var(--chart-1)]'], [t('r.rep.delivery'), delivery, 'bg-[var(--chart-2-line)]']].map(([label, v, c]) => {
                      const x = v as typeof dine
                      return (
                        <div key={label as string}>
                          <dt className="flex items-center gap-2 font-medium"><span aria-hidden className={`size-2.5 rounded-full ${c as string}`} />{label as string}<span className="tnum text-muted-foreground">{Math.round((x.orders / total) * 100)}%</span></dt>
                          <dd className="tnum pl-4.5 text-muted-foreground">{formatNumber(x.orders)} · {formatMoney(x.revenue)}</dd>
                        </div>
                      )
                    })}
                  </dl>
                </div>
              )}
            </Panel>
            <ChartCard title={t('r.rep.ordersDaily')} table={table(data.ordersSeries, [t('r.dash.colDate'), t('r.rep.orders')])}>
              <LazyChart kind="bar" data={rows(data.ordersSeries)} series={[{ key: 'value', label: t('r.rep.orders') }]} format={formatNumber} ariaLabel={t('r.rep.ordersDaily')} />
            </ChartCard>
          </div>
        </div>
      </div>
    </>
  )
}
