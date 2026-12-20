import { MoreHorizontal, PauseCircle, PlayCircle, ShieldCheck, UserMinus, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { Gate } from '@/components/shared/Gate'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { EditPermissionsSheet } from '@/features/administrators/EditPermissionsSheet'
import { useReactivateAdministrator, usePermissions, useRemoveMembership, useSuspendAdministrator } from '@/features/administrators/hooks'
import { InviteSheet } from '@/features/administrators/InviteSheet'
import { canInviteRole, canManageUser, RESTAURANT_ROLES, type StaffRole } from '@/features/administrators/permissions'
import { useMyRestaurant, useRestaurantId, useStaff } from '@/features/restaurant/hooks'
import { PersonCell } from '@/features/users/PersonCell'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import type { AdminListItem } from '@/services/types'
import type { Profile } from '@/types/db'

const DEFAULTS = { q: '', role: 'all', status: 'all' }
const STATUSES: Profile['status'][] = ['active', 'invited', 'suspended']
type Confirm = { kind: 'suspend' | 'reactivate' | 'remove'; row: AdminListItem } | null

export default function StaffPage() {
  const { t, formatDate } = useT()
  const rid = useRestaurantId()
  const { actor } = usePermissions()
  const restaurant = useMyRestaurant()
  const { data, isLoading, error, refetch } = useStaff()
  const { values, set, clear, resetKey, isFiltered } = useListParams(DEFAULTS)
  const [invite, setInvite] = useState(false)
  const [edit, setEdit] = useState<AdminListItem | null>(null)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const suspend = useSuspendAdministrator()
  const reactivate = useReactivateAdministrator()
  const remove = useRemoveMembership()

  const rows = useMemo(() => {
    const s = values.q.trim().toLowerCase()
    return (data ?? []).filter((p) => (!s || p.full_name.toLowerCase().includes(s) || p.email.toLowerCase().includes(s))
      && (values.role === 'all' || p.role === values.role) && (values.status === 'all' || p.status === values.status))
  }, [data, values])

  const canInvite = !!actor && canInviteRole(actor, 'waiter', rid)
  const manageable = (r: AdminListItem) => !!actor && canManageUser(actor, { id: r.id, role: r.role as StaffRole, restaurantId: r.restaurant_id })
  const head = (
    <PageHeader title={t('rnav.staff')} actions={<Gate allowed={canInvite && !!restaurant.data}><Button onClick={() => setInvite(true)}><UserPlus /> {t('r.staff.invite')}</Button></Gate>} />
  )
  if (error) return <>{head}<QueryError error={error} onRetry={() => refetch()} /></>

  const columns: Column<AdminListItem>[] = [
    { key: 'name', header: t('r.staff.colName'), cell: (p) => <PersonCell name={p.full_name} email={p.email} /> },
    { key: 'role', header: t('r.staff.colRole'), cell: (p) => t(`roles.${p.role}`) },
    { key: 'status', header: t('sa.colStatus'), cell: (p) => <StatusBadge status={p.status} /> },
    { key: 'last', header: t('sa.users.colLastSignIn'), className: 'tnum', cell: (p) => (p.last_sign_in_at ? formatDate(p.last_sign_in_at, true) : t('sa.users.never')) },
  ]
  const dialog = confirm && {
    suspend: { title: t('sa.adm.suspendTitle', { name: confirm.row.full_name }), text: t('sa.adm.suspendText'), label: t('sa.adm.actSuspend') },
    reactivate: { title: t('sa.adm.reactivateTitle', { name: confirm.row.full_name }), text: t('sa.adm.reactivateText'), label: t('sa.adm.actReactivate') },
    remove: { title: t('sa.adm.removeTitle', { name: confirm.row.full_name }), text: t('sa.adm.removeText'), label: t('sa.adm.actRemove') },
  }[confirm.kind]

  return (
    <>
      {head}
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('r.staff.search')}>
        <FilterSelect label={t('sa.filters.role')} value={values.role} onChange={(role) => set({ role })}
          options={[{ value: 'all', label: t('sa.filters.allRoles') }, ...RESTAURANT_ROLES.map((r) => ({ value: r, label: t(`roles.${r}`) }))]} />
        <FilterSelect label={t('sa.filters.status')} value={values.status} onChange={(status) => set({ status })}
          options={[{ value: 'all', label: t('sa.filters.allStatuses') }, ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]} />
      </DataTableToolbar>
      <DataTable
        columns={columns} rows={isLoading ? undefined : rows} rowKey={(p) => p.member_id ?? p.id} isLoading={isLoading} isError={false} onRetry={() => refetch()}
        filtered={isFiltered} onClearFilters={() => clear()}
        emptyTitle={t('r.staff.emptyTitle')} emptyDescription={t('r.staff.emptyText')}
        actions={(r) => manageable(r) ? (
          <DropdownMenu>
            <DropdownMenuTrigger className="flex size-8 items-center justify-center rounded-lg hover:bg-muted" aria-label={t('sa.table.rowActions', { name: r.full_name })}>
              <MoreHorizontal className="size-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setEdit(r)}><ShieldCheck /> {t('sa.adm.actEdit')}</DropdownMenuItem>
              {r.status === 'active' && <DropdownMenuItem onClick={() => setConfirm({ kind: 'suspend', row: r })}><PauseCircle /> {t('sa.adm.actSuspend')}</DropdownMenuItem>}
              {r.status === 'suspended' && <DropdownMenuItem onClick={() => setConfirm({ kind: 'reactivate', row: r })}><PlayCircle /> {t('sa.adm.actReactivate')}</DropdownMenuItem>}
              {r.member_id && <DropdownMenuItem onClick={() => setConfirm({ kind: 'remove', row: r })}><UserMinus /> {t('sa.adm.actRemove')}</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      />
      <InviteSheet open={invite} onClose={() => setInvite(false)} restaurant={restaurant.data ? { id: rid, name: restaurant.data.name } : undefined} />
      <EditPermissionsSheet target={edit} actor={actor} onClose={() => setEdit(null)} />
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
