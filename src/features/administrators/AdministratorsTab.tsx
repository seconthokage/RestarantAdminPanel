import { History, MoreHorizontal, PauseCircle, PlayCircle, ShieldCheck, UserMinus } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useAdmins } from '@/features/admins/hooks'
import { PersonCell } from '@/features/users/PersonCell'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { COMPACT_LIST } from '@/features/users/compactList'
import { cn } from '@/lib/utils'
import type { AdminListItem, AdminRole } from '@/services/types'
import type { Profile } from '@/types/db'
import { AdminActivitySheet } from './AdminActivitySheet'
import { EditPermissionsSheet } from './EditPermissionsSheet'
import { useReactivateAdministrator, useRemoveMembership, usePermissions, useSuspendAdministrator } from './hooks'
import { canManageUser, type StaffRole } from './permissions'

const DEFAULTS = { q: '', role: 'all', status: 'all' }
const PAGE_SIZE = 10
const ROLES: AdminRole[] = ['super_admin', 'platform_admin', 'restaurant_owner', 'restaurant_manager', 'waiter', 'kitchen_staff']
const STATUSES: Profile['status'][] = ['active', 'invited', 'suspended']

type Confirm = { kind: 'suspend' | 'reactivate' | 'remove'; row: AdminListItem } | null

export function AdministratorsTab() {
  const { t, formatDate } = useT()
  const { actor } = usePermissions()
  const { values, page, set, setPage, clear, resetKey, isFiltered } = useListParams(DEFAULTS)
  const { data, isLoading, isError, refetch } = useAdmins({ search: values.q, role: values.role as 'all', status: values.status as 'all', page, pageSize: PAGE_SIZE })
  const [edit, setEdit] = useState<AdminListItem | null>(null)
  const [activity, setActivity] = useState<{ id: string; name: string } | null>(null)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const suspend = useSuspendAdministrator()
  const reactivate = useReactivateAdministrator()
  const remove = useRemoveMembership()

  const manageable = (r: AdminListItem) => !!actor && canManageUser(actor, { id: r.id, role: r.role as StaffRole, restaurantId: r.restaurant_id })

  const columns: Column<AdminListItem>[] = [
    { key: 'name', header: t('sa.users.colName'), cell: (p) => <PersonCell name={p.full_name} email={p.email} /> },
    { key: 'role', header: t('sa.users.colRole'), cell: (p) => (
      <div className="min-w-0">
        <div className={cn('font-medium', p.role === 'super_admin' && 'text-primary-text')}>{t(`roles.${p.role}`)}</div>
        {p.restaurant_name && <div className="truncate text-caption text-muted-foreground">{p.restaurant_name}</div>}
      </div>
    ) },
    { key: 'status', header: t('sa.colStatus'), cell: (p) => <StatusBadge status={p.status} /> },
    { key: 'last', header: t('sa.users.colLastSignIn'), className: 'tnum', cell: (p) => <span className="tnum text-muted-foreground"><span className="md:hidden">{t('sa.users.colLastSignIn')}: </span>{p.last_sign_in_at ? formatDate(p.last_sign_in_at, true) : t('sa.users.never')}</span> },
  ]

  const dialog = confirm && {
    suspend: { title: t('sa.adm.suspendTitle', { name: confirm.row.full_name }), text: t('sa.adm.suspendText'), label: t('sa.adm.actSuspend') },
    reactivate: { title: t('sa.adm.reactivateTitle', { name: confirm.row.full_name }), text: t('sa.adm.reactivateText'), label: t('sa.adm.actReactivate') },
    remove: { title: t('sa.adm.removeTitle', { name: confirm.row.full_name }), text: t('sa.adm.removeText'), label: t('sa.adm.actRemove') },
  }[confirm.kind]

  return (
    <>
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('sa.users.searchPlaceholder')}>
        <FilterSelect label={t('sa.filters.role')} value={values.role} onChange={(role) => set({ role })}
          className="min-w-0 flex-1 sm:w-48 sm:flex-none"
          options={[{ value: 'all', label: t('sa.filters.allRoles') }, ...ROLES.map((r) => ({ value: r, label: t(`roles.${r}`) }))]} />
        <FilterSelect label={t('sa.filters.status')} value={values.status} onChange={(status) => set({ status })}
          className="min-w-0 flex-1 sm:w-48 sm:flex-none"
          options={[{ value: 'all', label: t('sa.filters.allStatuses') }, ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]} />
      </DataTableToolbar>
      <div className={COMPACT_LIST}>
        <DataTable
          columns={columns} rows={data?.items} rowKey={(p) => `${p.id}:${p.role}:${p.restaurant_id ?? ''}`} isLoading={isLoading} isError={isError} onRetry={() => refetch()}
          rowClassName={(p) => (p.status === 'suspended' ? 'border-destructive/40 bg-destructive/5' : undefined)}
          filtered={isFiltered} onClearFilters={() => clear(['tab'])}
          emptyTitle={t('sa.admins.emptyTitle')} emptyDescription={t('sa.admins.emptyText')}
          pagination={{ page, pageSize: PAGE_SIZE, total: data?.total ?? 0, onPageChange: setPage }}
          actions={(r) => manageable(r) ? (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex size-9 items-center justify-center rounded-lg hover:bg-muted" aria-label={t('sa.table.rowActions', { name: r.full_name })}>
                <MoreHorizontal className="size-4" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setEdit(r)}><ShieldCheck /> {t('sa.adm.actEdit')}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setActivity({ id: r.id, name: r.full_name })}><History /> {t('sa.adm.actActivity')}</DropdownMenuItem>
                {r.status === 'active' && <DropdownMenuItem onClick={() => setConfirm({ kind: 'suspend', row: r })}><PauseCircle /> {t('sa.adm.actSuspend')}</DropdownMenuItem>}
                {r.status === 'suspended' && <DropdownMenuItem onClick={() => setConfirm({ kind: 'reactivate', row: r })}><PlayCircle /> {t('sa.adm.actReactivate')}</DropdownMenuItem>}
                {r.member_id && <DropdownMenuItem onClick={() => setConfirm({ kind: 'remove', row: r })}><UserMinus /> {t('sa.adm.actRemove')}</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        />
      </div>
      <EditPermissionsSheet target={edit} actor={actor} onClose={() => setEdit(null)} />
      <AdminActivitySheet user={activity} onClose={() => setActivity(null)} />
      <ConfirmDialog
        open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null) }}
        title={dialog?.title ?? ''} description={dialog?.text} confirmLabel={dialog?.label}
        destructive={confirm?.kind !== 'reactivate'} requireReason={confirm?.kind === 'suspend'}
        onConfirm={(reason) => {
          if (!confirm) return
          const id = confirm.row.id
          return confirm.kind === 'suspend' ? suspend.mutateAsync({ id, reason }) : confirm.kind === 'reactivate' ? reactivate.mutateAsync(id) : remove.mutateAsync(confirm.row.member_id!)
        }}
      />
    </>
  )
}
