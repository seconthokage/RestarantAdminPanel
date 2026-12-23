import { MoreHorizontal, PauseCircle, PlayCircle, SearchX, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { EmptyState } from '@/components/shared/EmptyState'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { Gate } from '@/components/shared/Gate'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { MetricStripSkeleton, PanelSkeleton } from '@/components/shared/Skeletons'
import { MetricStrip } from '@/components/shared/StatCard'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { EditPermissionsSheet } from '@/features/administrators/EditPermissionsSheet'
import { useInvitations, useReactivateAdministrator, usePermissions, useRemoveMembership, useSuspendAdministrator } from '@/features/administrators/hooks'
import { InviteSheet } from '@/features/administrators/InviteSheet'
import { canInviteRole, canManageUser, RESTAURANT_ROLES, type StaffRole } from '@/features/administrators/permissions'
import { useMyRestaurant, useRestaurantId, useStaff } from '@/features/restaurant/hooks'
import { PendingInvitations } from '@/features/staff/PendingInvitations'
import { QuickInvite } from '@/features/staff/QuickInvite'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { AdminListItem } from '@/services/types'
import type { Profile } from '@/types/db'

const DEFAULTS = { q: '', role: 'all', status: 'all' }
const STATUSES: Profile['status'][] = ['active', 'invited', 'suspended']
type Confirm = { kind: 'suspend' | 'reactivate' | 'remove'; row: AdminListItem } | null

export default function StaffPage() {
  const { t, formatDate, formatNumber } = useT()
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

  // shortcut: first 100 pending invitations; paginate if a restaurant ever has more.
  const invitations = useInvitations({ search: '', status: 'pending', page: 1, pageSize: 100 })
  const pending = (invitations.data?.items ?? []).filter((i) => i.restaurant_id === rid)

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

  const dialog = confirm && {
    suspend: { title: t('sa.adm.suspendTitle', { name: confirm.row.full_name }), text: t('sa.adm.suspendText'), label: t('sa.adm.actSuspend') },
    reactivate: { title: t('sa.adm.reactivateTitle', { name: confirm.row.full_name }), text: t('sa.adm.reactivateText'), label: t('sa.adm.actReactivate') },
    remove: { title: t('sa.adm.removeTitle', { name: confirm.row.full_name }), text: t('sa.adm.removeText'), label: t('sa.adm.actRemove') },
  }[confirm.kind]

  const menu = (r: AdminListItem) => manageable(r) && (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-muted" aria-label={t('sa.table.rowActions', { name: r.full_name })}>
        <MoreHorizontal className="size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => setEdit(r)}><ShieldCheck /> {t('sa.adm.actEdit')}</DropdownMenuItem>
        {r.status === 'active' && <DropdownMenuItem onClick={() => setConfirm({ kind: 'suspend', row: r })}><PauseCircle /> {t('sa.adm.actSuspend')}</DropdownMenuItem>}
        {r.status === 'suspended' && <DropdownMenuItem onClick={() => setConfirm({ kind: 'reactivate', row: r })}><PlayCircle /> {t('sa.adm.actReactivate')}</DropdownMenuItem>}
        {r.member_id && <DropdownMenuItem onClick={() => setConfirm({ kind: 'remove', row: r })}><UserMinus /> {t('sa.adm.actRemove')}</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
  const groups = RESTAURANT_ROLES.map((role) => ({ role, people: rows.filter((p) => p.role === role) })).filter((g) => g.people.length > 0)
  const count = (s: Profile['status']) => (data ?? []).filter((p) => p.status === s).length
  const suspended = count('suspended')

  if (isLoading) {
    return <>{head}<div className="space-y-4" aria-busy="true"><MetricStripSkeleton n={4} /><PanelSkeleton rows={6} /></div></>
  }

  return (
    <>
      {head}
      <div className="space-y-4">
        <MetricStrip label={t('rnav.staff')} items={[
          { label: t('dr.staff.total'), value: formatNumber((data ?? []).length) },
          { label: t('status.active'), value: formatNumber(count('active')), tone: 'success' },
          { label: t('status.suspended'), value: formatNumber(suspended), tone: suspended > 0 ? 'danger' : 'default' },
          { label: t('dr.staff.pending'), value: invitations.data ? formatNumber(pending.length) : '—', tone: pending.length > 0 ? 'accent' : 'default' },
        ]} />
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('r.staff.search')}>
              <FilterSelect label={t('sa.filters.role')} value={values.role} onChange={(role) => set({ role })}
                options={[{ value: 'all', label: t('sa.filters.allRoles') }, ...RESTAURANT_ROLES.map((r) => ({ value: r, label: t(`roles.${r}`) }))]} />
              <FilterSelect label={t('sa.filters.status')} value={values.status} onChange={(status) => set({ status })}
                options={[{ value: 'all', label: t('sa.filters.allStatuses') }, ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]} />
            </DataTableToolbar>
            {groups.length === 0 ? (
              isFiltered
                ? <EmptyState icon={SearchX} title={t('sa.table.noResults')} description={t('sa.table.noResultsHint')} action={<Button variant="outline" onClick={() => clear()}>{t('sa.table.clearFilters')}</Button>} />
                : <EmptyState icon={Users} title={t('r.staff.emptyTitle')} description={t('r.staff.emptyText')} />
            ) : (
              <Card className="gap-0 py-0">
                {groups.map((g) => (
                  <section key={g.role} className="border-t first:border-t-0">
                    <h2 className="flex items-center justify-between gap-3 bg-sunken px-4 py-2.5 text-label text-primary-text sm:px-5">
                      {t(`roles.${g.role}`)}
                      <span className="tnum text-muted-foreground">{g.people.length}</span>
                    </h2>
                    <ul className="divide-y border-t">
                      {g.people.map((p, i) => (
                        <li key={p.member_id ?? p.id} className={cn('rise flex items-center gap-3 py-3 pr-2 pl-4 sm:pr-3 sm:pl-5', p.status === 'suspended' && 'bg-destructive/5')} style={{ '--i': i } as React.CSSProperties}>
                          <span aria-hidden className={cn('flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold', p.status === 'suspended' && 'text-muted-foreground')}>{p.full_name.slice(0, 1)}</span>
                          <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:flex-row md:items-center md:gap-4">
                            <div className="min-w-0 md:flex-1">
                              <div className="truncate font-medium">{p.full_name}</div>
                              <div className="truncate text-caption text-muted-foreground">{p.email}</div>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                              <span className="tnum text-caption text-muted-foreground md:text-right">{p.last_sign_in_at ? t('dr.staff.lastSignIn', { date: formatDate(p.last_sign_in_at, true) }) : t('dr.staff.neverSignedIn')}</span>
                              <span className="order-first md:order-none md:flex md:w-32 md:justify-end"><StatusBadge status={p.status} /></span>
                            </div>
                          </div>
                          <div className="flex w-11 shrink-0 justify-center">{menu(p)}</div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </Card>
            )}
          </div>
          <aside className="grid min-w-0 items-start gap-4 md:grid-cols-2 xl:grid-cols-1">
            {canInvite && restaurant.data && actor && <QuickInvite actor={actor} restaurantId={rid} />}
            <PendingInvitations query={invitations} items={pending} actor={actor} />
          </aside>
        </div>
      </div>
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
