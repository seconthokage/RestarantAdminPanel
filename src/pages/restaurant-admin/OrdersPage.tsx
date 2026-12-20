import { Plus } from 'lucide-react'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { Gate } from '@/components/shared/Gate'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useNow, useOrderCounts, useOrders } from '@/features/orders/hooks'
import { NextAction } from '@/features/orders/NextAction'
import { isActiveStatus } from '@/features/orders/policy'
import { cn } from '@/lib/utils'
import { NewOrderSheet } from '@/features/orders/NewOrderSheet'
import { OrderSheet } from '@/features/orders/OrderSheet'
import { useRestaurantPerms } from '@/features/restaurant/hooks'
import { OrderStatusBadge } from '@/features/restaurant/OrderStatusBadge'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import type { DatePreset, OrderListItem, OrderStatusFilter } from '@/services/types'

const DEFAULTS = { status: 'active', type: 'all', date: 'all', q: '', open: '' }
const TABS: OrderStatusFilter[] = ['active', 'new', 'accepted', 'preparing', 'ready', 'completed', 'cancelled', 'all']
const DATES: DatePreset[] = ['all', 'today', 'yesterday', '7d', '30d']
const PAGE_SIZE = 15

export default function OrdersPage() {
  const { t, formatMoney, formatDate } = useT()
  const { can } = useRestaurantPerms()
  const { values, set, clear, page, setPage, resetKey, isFiltered } = useListParams(DEFAULTS)
  const status = (TABS as string[]).includes(values.status) ? (values.status as OrderStatusFilter) : 'active'
  const counts = useOrderCounts()
  const { data, isLoading, error, refetch } = useOrders({
    status, type: values.type as 'all', date: values.date as DatePreset, search: values.q, page, pageSize: PAGE_SIZE,
  })
  const [creating, setCreating] = useState(false)
  const now = useNow(30_000)

  const head = (
    <PageHeader
      title={t('rnav.orders')}
      actions={<Gate allowed={can('orders.manage')}><Button onClick={() => setCreating(true)}><Plus /> {t('o.orders.newOrder')}</Button></Gate>}
    />
  )
  if (error) return <>{head}<QueryError error={error} onRetry={() => refetch()} /></>

  const columns: Column<OrderListItem>[] = [
    { key: 'no', header: t('o.orders.colNumber'), className: 'tnum font-semibold text-primary-text', cell: (o) => `#${o.number}` },
    { key: 'type', header: t('o.orders.type'), cell: (o) => <span>{t(`o.type.${o.type}`)}{o.table_name ? ` · ${o.table_name}` : ''}</span> },
    { key: 'customer', header: t('o.orders.customer'), cell: (o) => o.customer_name },
    { key: 'items', header: t('o.orders.items'), className: 'tnum', cell: (o) => o.items_count },
    { key: 'status', header: t('o.orders.status'), cell: (o) => <OrderStatusBadge status={o.status} /> },
    { key: 'total', header: t('o.orders.total'), className: 'tnum font-semibold', cell: (o) => formatMoney(o.total) },
    {
      key: 'at', header: t('o.orders.time'), className: 'tnum',
      cell: (o) => {
        if (!isActiveStatus(o.status)) return formatDate(o.created_at, true)
        const m = Math.max(0, Math.floor((now - new Date(o.created_at).getTime()) / 60_000))
        return <span className={cn('font-medium', m >= 25 ? 'text-destructive' : m >= 15 ? 'text-warning' : '')}>{t('o.kitchen.minutes', { n: m })}</span>
      },
    },
  ]
  return (
    <>
      {head}
      <Tabs value={status} onValueChange={(v) => set({ status: String(v) })} className="mb-4">
        <div className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <TabsList className="h-auto min-h-9 gap-0.5">
            {TABS.map((s) => (
              <TabsTrigger key={s} value={s}>
                {t(`o.tab.${s}`)}
                <span className={cn('tnum ml-1.5 rounded-full px-1.5 text-caption', (counts.data?.[s] ?? 0) > 0 && (s === 'new' || s === 'active') ? 'bg-accent font-semibold text-accent-foreground' : 'text-muted-foreground')}>{counts.data?.[s] ?? ''}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('o.orders.search')}>
        <FilterSelect label={t('o.orders.type')} value={values.type} onChange={(v) => set({ type: v })}
          options={[{ value: 'all', label: t('o.type.all') }, { value: 'dine_in', label: t('o.type.dine_in') }, { value: 'delivery', label: t('o.type.delivery') }]} />
        <FilterSelect label={t('o.orders.date')} value={values.date} onChange={(v) => set({ date: v })}
          options={DATES.map((d) => ({ value: d, label: t(`o.date.${d}`) }))} />
      </DataTableToolbar>
      <DataTable
        columns={columns} rows={isLoading ? undefined : data?.items} rowKey={(o) => o.id} isLoading={isLoading} isError={false} onRetry={() => refetch()}
        onRowClick={(o) => set({ open: o.id }, true)} rowLabel={(o) => t('o.orders.orderNo', { n: o.number })}
        filtered={isFiltered && (values.type !== 'all' || values.date !== 'all' || values.q !== '')} onClearFilters={() => clear(['status'])}
        actions={(o) => <NextAction order={o} />}
        emptyTitle={t('o.orders.emptyTitle')} emptyDescription={t('o.orders.emptyText')}
        emptyAction={can('orders.manage') ? <Button onClick={() => setCreating(true)}><Plus /> {t('o.orders.newOrder')}</Button> : undefined}
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total ?? 0, onPageChange: setPage }}
      />
      <OrderSheet id={values.open || null} onClose={() => set({ open: '' }, true)} />
      <NewOrderSheet open={creating} onClose={() => setCreating(false)} />
    </>
  )
}
