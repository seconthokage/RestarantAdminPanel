import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { ErrorState } from '@/components/shared/ErrorState'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useNow } from '@/features/orders/hooks'
import { OrderStatusBadge } from '@/features/restaurant/OrderStatusBadge'
import { useCustomer, useCustomers } from '@/features/restaurant/hooks'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { Customer } from '@/types/db'

const DEFAULTS = { q: '', sort: 'spent', dir: 'desc', seg: 'all' }
const SEGMENTS = ['all', 'regular', 'quiet'] as const
const SEG_LABEL = { all: 'dr.cust.segAll', regular: 'dr.cust.segRegular', quiet: 'dr.cust.segQuiet' } as const
const REGULAR_ORDERS = 3
const QUIET_DAYS = 30
const daysSince = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 86_400_000))
const isRegular = (c: Customer) => c.orders_count >= REGULAR_ORDERS
const isQuiet = (c: Customer, now: number) => !!c.last_order_at && daysSince(c.last_order_at, now) > QUIET_DAYS

function CustomerSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t, formatMoney, formatNumber, formatDate } = useT()
  const { data, isLoading, isError, refetch } = useCustomer(id)
  const c = data?.customer
  return (
    <Sheet open={!!id} onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="w-full data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{c?.name ?? t('rnav.customers')}</SheetTitle>
          <SheetDescription className="tnum">{c?.phone ?? ''}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          {isError && <ErrorState onRetry={() => refetch()} />}
          {isLoading && <Skeleton className="h-40 w-full rounded-xl" aria-busy="true" />}
          {data && c && (
            <>
              <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border text-sm">
                <div className="min-w-0 bg-popover p-3"><dt className="text-caption text-muted-foreground">{t('r.cust.colOrders')}</dt><dd className="tnum mt-0.5 font-semibold [overflow-wrap:anywhere]">{formatNumber(c.orders_count)}</dd></div>
                <div className="min-w-0 bg-popover p-3"><dt className="text-caption text-muted-foreground">{t('r.cust.colSpent')}</dt><dd className="tnum mt-0.5 font-semibold [overflow-wrap:anywhere]">{formatMoney(c.total_spent)}</dd></div>
                <div className="min-w-0 bg-popover p-3"><dt className="text-caption text-muted-foreground">{t('r.cust.colLast')}</dt><dd className="tnum mt-0.5 font-semibold [overflow-wrap:anywhere]">{c.last_order_at ? formatDate(c.last_order_at) : t('r.cust.never')}</dd></div>
              </dl>
              <h3 className="text-sm font-semibold">{t('r.cust.history')}</h3>
              {data.orders.length === 0 ? <p className="text-sm text-muted-foreground">{t('r.cust.noOrders')}</p> : (
                <ul className="divide-y">
                  {data.orders.map((o) => (
                    <li key={o.id} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0 space-y-1">
                        <div className="truncate text-sm font-medium">{t('r.dash.orderNo', { id: `#${o.number}` })}</div>
                        <div className="text-caption text-muted-foreground">{t(`r.dash.orderType.${o.type}`)} · {formatDate(o.created_at, true)}</div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <div className="tnum text-sm font-semibold">{formatMoney(o.total)}</div>
                        <OrderStatusBadge status={o.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

export default function CustomersPage() {
  const { t, formatMoney, formatNumber, formatDate } = useT()
  const { data, isLoading, error, refetch } = useCustomers()
  const { values, set, clear, resetKey, isFiltered } = useListParams(DEFAULTS)
  const [open, setOpen] = useState<string | null>(null)

  const now = useNow(60_000)
  const seg = SEGMENTS.find((x) => x === values.seg) ?? 'all'
  const counts = { all: data?.length ?? 0, regular: data?.filter(isRegular).length ?? 0, quiet: data?.filter((c) => isQuiet(c, now)).length ?? 0 }

  const rows = useMemo(() => {
    const s = values.q.trim().toLowerCase()
    const k = values.dir === 'asc' ? 1 : -1
    const val = (c: Customer) => (values.sort === 'orders' ? c.orders_count : values.sort === 'last' ? new Date(c.last_order_at ?? 0).getTime() : c.total_spent)
    return (data ?? [])
      .filter((c) => (!s || c.name.toLowerCase().includes(s) || c.phone.includes(s)) && (seg === 'all' || (seg === 'regular' ? isRegular(c) : isQuiet(c, now))))
      .sort((a, b) => k * (val(a) - val(b)))
  }, [data, values, seg, now])

  const head = <PageHeader title={t('rnav.customers')} />
  if (error) return <>{head}<QueryError error={error} onRetry={() => refetch()} /></>

  const columns: Column<Customer>[] = [
    {
      key: 'name', header: t('r.cust.colName'),
      cell: (c) => (
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold', isRegular(c) ? 'bg-accent text-accent-foreground' : 'bg-muted')}>{c.name.slice(0, 1)}</span>
          <span className="truncate font-medium">{c.name}</span>
        </div>
      ),
    },
    { key: 'phone', header: t('r.cust.colPhone'), className: 'tnum', cell: (c) => c.phone },
    { key: 'orders', header: t('r.cust.colOrders'), sortKey: 'orders', className: 'tnum', cell: (c) => formatNumber(c.orders_count) },
    { key: 'spent', header: t('r.cust.colSpent'), sortKey: 'spent', className: 'tnum', cell: (c) => formatMoney(c.total_spent) },
    {
      key: 'last', header: t('r.cust.colLast'), sortKey: 'last', className: 'tnum',
      cell: (c) => {
        if (!c.last_order_at) return t('r.cust.never')
        const days = daysSince(c.last_order_at, now)
        return (
          <>
            <span className={cn('block', days > QUIET_DAYS && 'font-medium text-warning')}>{days === 0 ? t('dr.cust.today') : t('dr.cust.daysAgo', { n: days })}</span>
            <span className="block text-caption text-muted-foreground">{formatDate(c.last_order_at)}</span>
          </>
        )
      },
    },
  ]
  return (
    <>
      {head}
      <Tabs value={seg} onValueChange={(v) => set({ seg: String(v) })} className="mb-4">
        <div className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <TabsList aria-label={t('dr.cust.segments')} className="h-auto min-h-9 gap-0.5">
            {SEGMENTS.map((x) => (
              <TabsTrigger key={x} value={x}>{t(SEG_LABEL[x])}{data && <span className="tnum ml-1.5 text-caption opacity-80">{counts[x]}</span>}</TabsTrigger>
            ))}
          </TabsList>
        </div>
        <p className="text-caption text-muted-foreground">{t('dr.cust.rule', { orders: REGULAR_ORDERS, days: QUIET_DAYS })}</p>
      </Tabs>
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('r.cust.search')} />
      <DataTable
        columns={columns} rows={isLoading ? undefined : rows} rowKey={(c) => c.id} isLoading={isLoading} isError={false} onRetry={() => refetch()}
        sort={{ key: values.sort, dir: values.dir as 'asc' }} onSort={(s) => set({ sort: s.key, dir: s.dir })}
        onRowClick={(c) => setOpen(c.id)} rowLabel={(c) => c.name}
        filtered={isFiltered} onClearFilters={() => clear()}
        emptyTitle={t('r.cust.emptyTitle')} emptyDescription={t('r.cust.emptyText')}
      />
      <CustomerSheet id={open} onClose={() => setOpen(null)} />
    </>
  )
}
