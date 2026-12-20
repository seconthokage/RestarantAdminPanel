import { Eye, MoreHorizontal, PauseCircle, PlayCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { useRestaurants } from '@/features/restaurants/hooks'
import { usePermissions } from '@/features/administrators/hooks'
import { RestaurantAvatar } from '@/features/restaurants/RestaurantAvatar'
import { StatusDialog, type StatusAction } from '@/features/restaurants/StatusDialog'
import { RESTAURANT_STATUSES, canReactivate, canSuspend } from '@/features/restaurants/utils'
import { usePlans } from '@/features/subscriptions/hooks'
import type { RestaurantListItem } from '@/services/types'

const DEFAULTS = { q: '', status: 'all', plan: 'all', sort: 'created_at', dir: 'desc' }
const PAGE_SIZE = 10

export default function RestaurantsPage() {
  const { t, formatNumber, formatDate } = useT()
  const nav = useNavigate()
  const { values, page, set, setPage, clear, resetKey, isFiltered } = useListParams(DEFAULTS)
  const [action, setAction] = useState<StatusAction>(null)
  const plans = usePlans()
  const { can } = usePermissions()
  const manage = can('restaurants.manage')
  const params = {
    search: values.q, status: values.status as 'all', planId: values.plan,
    sort: values.sort as 'name', dir: values.dir as 'asc', page, pageSize: PAGE_SIZE,
  }
  const { data, isLoading, isError, refetch } = useRestaurants(params)

  const columns: Column<RestaurantListItem>[] = [
    {
      key: 'name', header: t('sa.restaurants.colName'), sortKey: 'name',
      cell: (r) => (
        <div className="flex min-w-0 items-center gap-3">
          <RestaurantAvatar restaurant={r} />
          <div className="min-w-0"><div className="truncate font-medium">{r.name}</div><div className="truncate text-xs text-muted-foreground">{r.slug}</div></div>
        </div>
      ),
    },
    { key: 'owner', header: t('sa.restaurants.colOwner'), cell: (r) => r.owner_name },
    { key: 'category', header: t('sa.restaurants.colCategory'), cell: (r) => r.category },
    { key: 'plan', header: t('sa.restaurants.colPlan'), cell: (r) => <span className="capitalize">{r.plan_code}</span> },
    { key: 'status', header: t('sa.restaurants.colStatus'), cell: (r) => <StatusBadge status={r.status} /> },
    { key: 'orders', header: t('sa.restaurants.colOrders'), sortKey: 'orders', className: 'tnum', cell: (r) => formatNumber(r.orders_count) },
    { key: 'created', header: t('sa.restaurants.colCreated'), sortKey: 'created_at', className: 'tnum', cell: (r) => formatDate(r.created_at) },
  ]

  return (
    <>
      <PageHeader title={t('nav.restaurants')} />
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('sa.restaurants.searchPlaceholder')}>
        <FilterSelect label={t('sa.filters.status')} value={values.status} onChange={(status) => set({ status })}
          options={[{ value: 'all', label: t('sa.filters.allStatuses') }, ...RESTAURANT_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]} />
        <FilterSelect label={t('sa.filters.plan')} value={values.plan} onChange={(plan) => set({ plan })}
          options={[{ value: 'all', label: t('sa.filters.allPlans') }, ...(plans.data ?? []).map((p) => ({ value: p.id, label: p.name }))]} />
      </DataTableToolbar>
      <DataTable
        columns={columns} rows={data?.items} rowKey={(r) => r.id} isLoading={isLoading} isError={isError} onRetry={() => refetch()}
        sort={{ key: values.sort, dir: values.dir as 'asc' }} onSort={(s) => set({ sort: s.key, dir: s.dir })}
        onRowClick={(r) => nav(`/platform/restaurants/${r.id}`)} rowLabel={(r) => r.name}
        filtered={isFiltered} onClearFilters={() => clear()}
        emptyTitle={t('sa.restaurants.emptyTitle')} emptyDescription={t('sa.restaurants.emptyText')}
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total ?? 0, onPageChange: setPage }}
        actions={(r) => (
          <DropdownMenu>
            <DropdownMenuTrigger className="flex size-8 items-center justify-center rounded-lg hover:bg-muted" aria-label={t('sa.table.rowActions', { name: r.name })}>
              <MoreHorizontal className="size-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => nav(`/platform/restaurants/${r.id}`)}><Eye /> {t('sa.restaurants.view')}</DropdownMenuItem>
              {canSuspend(r) && <DropdownMenuItem disabled={!manage} title={manage ? undefined : t('sa.adm.noPerm')} onClick={() => setAction({ id: r.id, name: r.name, mode: 'suspend' })}><PauseCircle /> {t('sa.restaurants.suspend')}</DropdownMenuItem>}
              {canReactivate(r) && <DropdownMenuItem disabled={!manage} title={manage ? undefined : t('sa.adm.noPerm')} onClick={() => setAction({ id: r.id, name: r.name, mode: 'reactivate' })}><PlayCircle /> {t('sa.restaurants.reactivate')}</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      />
      <StatusDialog action={action} onClose={() => setAction(null)} />
    </>
  )
}
