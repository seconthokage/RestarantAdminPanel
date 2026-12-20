import { MoreHorizontal, Plus, Printer, QrCode, Table2, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { Gate } from '@/components/shared/Gate'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useNow, useDeleteTable, useSetTableStatus, useTables } from '@/features/orders/hooks'
import { QrDialog } from '@/features/orders/QrDialog'
import { TableSheet } from '@/features/orders/TableSheet'
import { useMyRestaurant, useRestaurantPerms } from '@/features/restaurant/hooks'
import { OrderStatusBadge } from '@/features/restaurant/OrderStatusBadge'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { TableListItem } from '@/services/types'
import type { TableStatus } from '@/types/db'

const STATUSES: TableStatus[] = ['available', 'occupied', 'reserved', 'cleaning']
const dot: Record<TableStatus, string> = { available: 'bg-success', occupied: 'bg-accent', reserved: 'bg-info', cleaning: 'bg-muted-foreground' }
const tile: Record<TableStatus, string> = {
  available: 'border-success/30', occupied: 'border-accent/60 bg-accent/5', reserved: 'border-info/40', cleaning: 'border-dashed',
}
const tone: Record<TableStatus, string> = {
  available: 'text-success bg-success/10', occupied: 'text-accent-foreground bg-accent', reserved: 'text-info bg-info/10', cleaning: 'text-muted-foreground bg-muted',
}

export default function TablesPage() {
  const { t, formatMoney } = useT()
  const { can } = useRestaurantPerms()
  const manage = can('tables.manage')
  const { data, isLoading, error, refetch } = useTables()
  const { data: restaurant } = useMyRestaurant()
  const setStatus = useSetTableStatus()
  const del = useDeleteTable()
  const now = useNow(30_000)
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState<TableListItem | 'new' | null>(null)
  const [qr, setQr] = useState<TableListItem | null>(null)
  const [deleting, setDeleting] = useState<TableListItem | null>(null)

  const head = (
    <PageHeader
      title={t('rnav.tables')}
      actions={<>
        <Link to="/dashboard/tables/print" className={buttonVariants({ variant: 'outline' })}><Printer /> {t('o.tables.printAll')}</Link>
        <Gate allowed={manage}><Button onClick={() => setEditing('new')}><Plus /> {t('o.tables.add')}</Button></Gate>
      </>}
    />
  )
  if (error) return <>{head}<QueryError error={error} onRetry={() => refetch()} /></>
  const rows = (data ?? []).filter((x) => filter === 'all' || x.status === filter)

  return (
    <>
      {head}
      <div role="group" aria-label={t('o.orders.status')} className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {(['all', ...STATUSES] as const).map((s) => {
          const n = s === 'all' ? (data?.length ?? 0) : (data ?? []).filter((x) => x.status === s).length
          const on = filter === s
          return (
            <button key={s} type="button" aria-pressed={on} onClick={() => setFilter(s)}
              className={cn('inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-label active:scale-95', on ? 'border-accent bg-accent text-accent-foreground' : 'bg-card text-muted-foreground hover:text-foreground')}>
              {s !== 'all' && <span aria-hidden className={cn('size-2 rounded-full', dot[s])} />}
              {s === 'all' ? t('o.tables.allStatuses') : t(`o.tableStatus.${s}`)}
              <span className="tnum opacity-80">{n}</span>
            </button>
          )
        })}
      </div>
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState icon={Table2} title={data?.length ? t('o.tables.noMatch') : t('o.tables.emptyTitle')} description={data?.length ? undefined : t('o.tables.emptyText')}
          action={!data?.length && manage ? <Button onClick={() => setEditing('new')}><Plus /> {t('o.tables.add')}</Button> : undefined} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((x, xi) => {
            const mins = x.active_order ? Math.max(0, Math.floor((now - new Date(x.active_order.created_at).getTime()) / 60_000)) : 0
            return (
              <li key={x.id} className="rise" style={{ '--i': xi } as React.CSSProperties}>
                <Card className={cn('h-full gap-3 border px-4 ring-0 transition-transform duration-200 hover:-translate-y-0.5', tile[x.status], !x.is_active && 'opacity-60')}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-xl font-bold tracking-tight">{x.name}</h2>
                      <p className="flex items-center gap-1 text-sm text-muted-foreground"><Users className="size-3.5" aria-hidden />{t('o.tables.seats', { n: x.capacity })}</p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t('o.tables.actions', { name: x.name })} />}><MoreHorizontal /></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setQr(x)}><QrCode /> {t('o.tables.qr')}</DropdownMenuItem>
                        {manage && (
                          <>
                            <DropdownMenuItem onClick={() => setEditing(x)}>{t('r.edit')}</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {/* base-ui: a menu Label must live inside a Group, otherwise the menu fails to render */}
                            <DropdownMenuGroup>
                              <DropdownMenuLabel>{t('o.tables.setStatus')}</DropdownMenuLabel>
                              {STATUSES.filter((s) => s !== x.status).map((s) => (
                                <DropdownMenuItem key={s} onClick={() => setStatus.mutate({ id: x.id, status: s })}>{t(`o.tableStatus.${s}`)}</DropdownMenuItem>
                              ))}
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onClick={() => setDeleting(x)}>{t('r.delete')}</DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="outline" className={cn('border-transparent', tone[x.status])}>{t(`o.tableStatus.${x.status}`)}</Badge>
                    {!x.is_active && <Badge variant="outline">{t('o.tables.inactive')}</Badge>}
                  </div>
                  {x.active_order ? (
                    <div className="space-y-1 text-sm">
                      <div className="flex items-center justify-between gap-2"><span className="tnum font-semibold text-primary-text">#{x.active_order.number}</span><OrderStatusBadge status={x.active_order.status} /></div>
                      <div className="tnum flex justify-between text-muted-foreground"><span>{formatMoney(x.active_order.total)}</span><span>{t('o.kitchen.minutes', { n: mins })}</span></div>
                    </div>
                  ) : <p className="text-sm text-muted-foreground">{t('o.tables.noOrder')}</p>}
                </Card>
              </li>
            )
          })}
        </ul>
      )}
      <TableSheet target={editing} onClose={() => setEditing(null)} />
      <QrDialog table={qr} slug={restaurant?.slug ?? ''} restaurantName={restaurant?.name ?? ''} onClose={() => setQr(null)} />
      <ConfirmDialog
        open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null) }} destructive
        title={t('o.tables.deleteTitle', { name: deleting?.name ?? '' })} description={t('o.tables.deleteText')} confirmLabel={t('r.delete')}
        onConfirm={async () => { try { await del.mutateAsync(deleting!.id) } catch (e) { throw e } }}
      />
    </>
  )
}
