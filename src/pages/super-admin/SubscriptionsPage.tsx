import { Check, Info, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { ErrorState } from '@/components/shared/ErrorState'
import { EmptyState } from '@/components/shared/EmptyState'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { PageHeader } from '@/components/shared/PageHeader'
import { PanelSkeleton } from '@/components/shared/Skeletons'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { Gate } from '@/components/shared/Gate'
import { usePermissions } from '@/features/administrators/hooks'
import { PlanSheet, type PlanTarget } from '@/features/subscriptions/PlanSheet'
import { usePlans, useSavePlan, useSubscriptions } from '@/features/subscriptions/hooks'
import { featureKey } from '@/features/subscriptions/utils'
import { cn } from '@/lib/utils'
import type { SubscriptionListItem } from '@/services/types'
import type { Subscription } from '@/types/db'

const DEFAULTS = { tab: 'plans', q: '', plan: 'all', status: 'all' }
const PAGE_SIZE = 10
const SUB_STATUSES: Subscription['status'][] = ['active', 'trialing', 'past_due', 'cancelled']

function PlansTab() {
  const { t, formatMoney, formatNumber } = useT()
  const { data: plans, isLoading, isError, refetch } = usePlans()
  const save = useSavePlan()
  const [target, setTarget] = useState<PlanTarget>(null)
  const manage = usePermissions().can('subscriptions.manage')
  const limit = (n: number | null) => (n === null ? t('sa.plans.unlimited') : formatNumber(n))

  if (isError) return <ErrorState onRetry={() => refetch()} />
  if (isLoading || !plans) {
    return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">{[0, 1, 2, 3].map((i) => <PanelSkeleton key={i} rows={6} />)}</div>
  }
  return (
    <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex max-w-prose items-start gap-2 text-sm text-muted-foreground"><Info className="mt-0.5 size-4 shrink-0" aria-hidden />{t('sa.plans.paymentNote')}</p>
        <Gate allowed={manage}><Button className="h-10 shrink-0" onClick={() => setTarget('new')}><Plus /> {t('sa.plans.new')}</Button></Gate>
      </div>
      {plans.length === 0 ? (
        <EmptyState title={t('sa.plans.emptyTitle')} description={t('sa.plans.emptyText')} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {plans.map((p, i) => (
            <Card key={p.id} className={cn('rise gap-0 py-0', !p.is_active && 'border border-dashed ring-0')} style={{ '--i': i } as React.CSSProperties}>
              <div className="border-b p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-title [overflow-wrap:anywhere]">{p.name}</h2>
                    <div className="text-caption text-muted-foreground">{p.code}</div>
                  </div>
                  <label className="flex min-h-11 items-center gap-2 text-caption text-muted-foreground">
                    {p.is_active ? t('sa.plans.active') : t('sa.plans.inactive')}
                    <Switch size="sm" checked={p.is_active} disabled={save.isPending} aria-label={t('sa.plans.active')}
                      onCheckedChange={(is_active) => { const { id, ...rest } = p; save.mutate({ id, input: { ...rest, is_active } }) }} />
                  </label>
                </div>
                <div className="mt-3 text-figure text-primary-text [overflow-wrap:anywhere]">{formatMoney(p.price_monthly)}</div>
                <div className="text-caption text-muted-foreground">/ {t('sa.plans.perMonth')}</div>
              </div>
              <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                <dl className="space-y-1.5 text-sm">
                  {([['duration', formatNumber(p.duration_days)], ['max_restaurants', limit(p.max_restaurants)], ['max_employees', limit(p.max_employees)], ['max_products', limit(p.max_products)]] as const).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{t(`sa.plans.${k}`)}</dt><dd className="tnum font-semibold">{v}</dd></div>
                  ))}
                </dl>
                <ul className="flex-1 space-y-1.5 border-t pt-4 text-sm">
                  {p.features.map((f) => {
                    const k = featureKey(f)
                    return <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{k ? t(k) : f}</span></li>
                  })}
                </ul>
                <Gate allowed={manage}><Button variant="outline" className="h-10 w-full" onClick={() => setTarget(p)}><Pencil /> {t('sa.plans.edit')}</Button></Gate>
              </div>
            </Card>
          ))}
        </div>
      )}
      <PlanSheet target={target} plans={plans} onClose={() => setTarget(null)} />
    </>
  )
}

function SubscriptionsTab() {
  const { t, formatDate, formatMoney, formatNumber } = useT()
  const { values, page, set, setPage, clear, resetKey } = useListParams(DEFAULTS)
  const plans = usePlans()
  const { data, isLoading, isError, refetch } = useSubscriptions({ search: values.q, planId: values.plan, status: values.status as 'all', page, pageSize: PAGE_SIZE })
  const filtered = values.q !== '' || values.plan !== 'all' || values.status !== 'all'

  const [now] = useState(() => Date.now())
  const remaining = (s: SubscriptionListItem) => {
    if (s.status === 'cancelled') return null
    const n = Math.ceil((Date.parse(s.current_period_end) - now) / 86_400_000)
    return n < 0
      ? <div className="text-caption font-semibold text-destructive">{t('ds.subs.expired', { n: formatNumber(-n) })}</div>
      : <div className={cn('text-caption', n <= 7 ? 'font-semibold text-warning' : 'text-muted-foreground')}>{n === 0 ? t('ds.subs.endsToday') : t('ds.subs.daysLeft', { n: formatNumber(n) })}</div>
  }

  const columns: Column<SubscriptionListItem>[] = [
    { key: 'restaurant', header: t('common.restaurant'), cell: (s) => <span className="font-semibold">{s.restaurant_name}</span> },
    { key: 'status', header: t('sa.colStatus'), cell: (s) => <StatusBadge status={s.status} /> },
    { key: 'plan', header: t('sa.restaurants.colPlan'), cell: (s) => <div><div className="font-medium">{s.plan_name}</div><div className="tnum text-caption text-muted-foreground">{formatMoney(s.price_monthly)} / {t('sa.plans.perMonth')}</div></div> },
    { key: 'end', header: t('sa.restaurants.periodEnd'), className: 'tnum', cell: (s) => <div><div className="tnum">{formatDate(s.current_period_end)}</div>{remaining(s)}</div> },
  ]
  return (
    <>
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('sa.subs.searchPlaceholder')}>
        <FilterSelect label={t('sa.filters.plan')} value={values.plan} onChange={(plan) => set({ plan })}
          className="min-w-0 flex-1 sm:w-48 sm:flex-none"
          options={[{ value: 'all', label: t('sa.filters.allPlans') }, ...(plans.data ?? []).map((p) => ({ value: p.id, label: p.name }))]} />
        <FilterSelect label={t('sa.filters.status')} value={values.status} onChange={(status) => set({ status })}
          className="min-w-0 flex-1 sm:w-48 sm:flex-none"
          options={[{ value: 'all', label: t('sa.filters.allStatuses') }, ...SUB_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]} />
      </DataTableToolbar>
      <DataTable
        columns={columns} rows={data?.items} rowKey={(s) => s.id} isLoading={isLoading} isError={isError} onRetry={() => refetch()}
        rowClassName={(s) => (s.status === 'past_due' ? 'border-destructive/40 bg-destructive/5' : undefined)}
        filtered={filtered} onClearFilters={() => clear(['tab'])}
        emptyTitle={t('sa.subs.emptyTitle')} emptyDescription={t('sa.subs.emptyText')}
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total ?? 0, onPageChange: setPage }}
      />
    </>
  )
}

export default function SubscriptionsPage() {
  const { t } = useT()
  const { values, set } = useListParams(DEFAULTS)
  const tab = values.tab === 'subs' ? 'subs' : 'plans'
  return (
    <>
      <PageHeader title={t('nav.subscriptions')} />
      <Tabs value={tab} onValueChange={(v) => set({ tab: String(v), q: '', plan: 'all', status: 'all' })} className="mb-4">
        <TabsList>
          <TabsTrigger value="plans">{t('sa.subs.tabPlans')}</TabsTrigger>
          <TabsTrigger value="subs">{t('sa.subs.tabSubs')}</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === 'plans' ? <PlansTab /> : <SubscriptionsTab />}
    </>
  )
}
