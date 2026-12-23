import { useSearchParams } from 'react-router-dom'
import { LazyChart } from '@/components/charts/LazyChart'
import { ChartCard } from '@/components/shared/ChartCard'
import { ErrorState } from '@/components/shared/ErrorState'
import { PageHeader } from '@/components/shared/PageHeader'
import { parseRange, RangeTabs } from '@/components/shared/RangeTabs'
import { Panel } from '@/components/shared/Panel'
import { PanelSkeleton } from '@/components/shared/Skeletons'
import { useChartData } from '@/hooks/useChartData'
import { useT } from '@/hooks/useT'
import { useGmvSeries, useRevenueSeries, useRevenueSummary } from '@/features/revenue/hooks'

export default function RevenuePage() {
  const { t, formatMoney, formatNumber } = useT()
  const [sp, setSp] = useSearchParams()
  const range = parseRange(sp.get('range'))
  const { rows, table } = useChartData()
  const series = useRevenueSeries(range)
  const summary = useRevenueSummary(range)
  const gmv = useGmvSeries(range)
  const retry = () => { void series.refetch(); void summary.refetch(); void gmv.refetch() }

  const planMax = Math.max(1, ...(summary.data?.byPlan ?? []).map((p) => p.value))

  return (
    <>
      <PageHeader title={t('nav.revenue')} description={t('sa.revenue.description')}
        actions={<RangeTabs value={range} onChange={(r) => setSp(r === '30d' ? {} : { range: r }, { replace: true })} />} />
      {series.isError || summary.isError || gmv.isError ? (
        <ErrorState onRetry={retry} />
      ) : !series.data || !summary.data || !gmv.data ? (
        <div className="space-y-4" aria-busy="true">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"><PanelSkeleton chart /><PanelSkeleton rows={4} /></div>
          <PanelSkeleton chart />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <ChartCard
              title={t('sa.revenue.chartTitle')}
              table={table(series.data, [t('sa.chart.date'), t('sa.revenue.chartTitle')], formatMoney)}
              headline={
                <div>
                  <div className="text-figure-lg text-primary-text [overflow-wrap:anywhere]">{formatMoney(summary.data.total)}</div>
                  <div className="text-caption text-muted-foreground">{t('sa.revenue.period')}</div>
                </div>
              }
            >
              <LazyChart kind="area" data={rows(series.data)} series={[{ key: 'value', label: t('sa.revenue.chartTitle') }]} format={formatMoney} ariaLabel={t('sa.revenue.chartTitle')} />
            </ChartCard>

            <Panel title={t('ds.revenue.subscriptions')}>
              <dl className="space-y-4">
                {[
                  [t('sa.revenue.mrr'), formatMoney(summary.data.mrr)],
                  [t('sa.revenue.arpu'), formatMoney(summary.data.arpu)],
                  [t('sa.revenue.paying'), formatNumber(summary.data.paying)],
                ].map(([label, v]) => (
                  <div key={label}>
                    <dt className="text-label text-muted-foreground">{label}</dt>
                    <dd className="tnum mt-0.5 text-xl font-semibold [overflow-wrap:anywhere]">{v}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="mt-5 border-t pt-4 text-label text-muted-foreground">{t('sa.revenue.byPlan')}</h3>
              <ul className="mt-3 space-y-3">
                {summary.data.byPlan.map((p) => (
                  <li key={p.plan_id}>
                    <div className="flex flex-wrap justify-between gap-x-3 text-sm"><span>{p.name}</span><span className="tnum font-semibold">{formatMoney(p.value)}</span></div>
                    <div aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${(p.value / planMax) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <ChartCard
            title={t('sa.revenue.gmvTitle')}
            table={table(gmv.data, [t('sa.chart.date'), t('sa.revenue.gmvTitle')], formatMoney)}
            headline={
              <div>
                <div className="text-figure [overflow-wrap:anywhere]">{formatMoney(gmv.data.reduce((n, p) => n + p.value, 0))}</div>
                <p className="max-w-prose text-caption text-muted-foreground">{t('sa.revenue.gmvNote')}</p>
              </div>
            }
          >
            <LazyChart kind="bar" data={rows(gmv.data)} series={[{ key: 'value', label: t('sa.revenue.gmvTitle') }]} format={formatMoney} ariaLabel={t('sa.revenue.gmvTitle')} />
          </ChartCard>
        </div>
      )}
    </>
  )
}
