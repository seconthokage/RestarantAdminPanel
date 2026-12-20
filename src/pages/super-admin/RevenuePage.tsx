import { useSearchParams } from 'react-router-dom'
import { LazyChart } from '@/components/charts/LazyChart'
import { ChartCard } from '@/components/shared/ChartCard'
import { ErrorState } from '@/components/shared/ErrorState'
import { PageHeader } from '@/components/shared/PageHeader'
import { parseRange, RangeTabs } from '@/components/shared/RangeTabs'
import { MetricStrip } from '@/components/shared/StatCard'
import { Skeleton } from '@/components/ui/skeleton'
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

  return (
    <>
      <PageHeader title={t('nav.revenue')} description={t('sa.revenue.description')}
        actions={<RangeTabs value={range} onChange={(r) => setSp(r === '30d' ? {} : { range: r }, { replace: true })} />} />
      {series.isError || summary.isError || gmv.isError ? (
        <ErrorState onRetry={retry} />
      ) : !series.data || !summary.data || !gmv.data ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-[88px] rounded-xl" />
          <div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-[340px] rounded-xl" /><Skeleton className="h-[340px] rounded-xl" /></div>
          <Skeleton className="h-[340px] rounded-xl" />
        </div>
      ) : (
        <div className="space-y-4">
          <MetricStrip items={[
            { label: t('sa.revenue.period'), value: formatMoney(summary.data.total), tone: 'accent' },
            { label: t('sa.revenue.mrr'), value: formatMoney(summary.data.mrr) },
            { label: t('sa.revenue.arpu'), value: formatMoney(summary.data.arpu) },
            { label: t('sa.revenue.paying'), value: formatNumber(summary.data.paying) },
          ]} />
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title={t('sa.revenue.chartTitle')} table={table(series.data, [t('sa.chart.date'), t('sa.revenue.chartTitle')], formatMoney)}>
              <LazyChart kind="line" data={rows(series.data)} series={[{ key: 'value', label: t('sa.revenue.chartTitle') }]} format={formatMoney} ariaLabel={t('sa.revenue.chartTitle')} />
            </ChartCard>
            <ChartCard
              title={t('sa.revenue.byPlan')}
              table={{ headers: [t('sa.restaurants.colPlan'), t('sa.revenue.chartTitle')], rows: summary.data.byPlan.map((p) => [p.name, formatMoney(p.value)]) }}
            >
              <LazyChart kind="bar" data={summary.data.byPlan.map((p) => ({ x: p.name, value: p.value }))} series={[{ key: 'value', label: t('sa.revenue.chartTitle') }]} format={formatMoney} ariaLabel={t('sa.revenue.byPlan')} />
            </ChartCard>
          </div>
          <ChartCard title={t('sa.revenue.gmvTitle')} table={table(gmv.data, [t('sa.chart.date'), t('sa.revenue.gmvTitle')], formatMoney)}>
            <LazyChart kind="bar" data={rows(gmv.data)} series={[{ key: 'value', label: t('sa.revenue.gmvTitle') }]} format={formatMoney} ariaLabel={t('sa.revenue.gmvTitle')} />
          </ChartCard>
          <p className="text-sm text-muted-foreground">{t('sa.revenue.gmvNote')}</p>
        </div>
      )}
    </>
  )
}
