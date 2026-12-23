import { DataTable, type Column } from '@/components/shared/DataTable'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { PersonCell } from '@/features/users/PersonCell'
import { useUsers } from '@/features/users/hooks'
import { COMPACT_LIST } from '@/features/users/compactList'
import { cn } from '@/lib/utils'
import type { PlatformRole, Profile } from '@/types/db'

const DEFAULTS = { q: '', role: 'all', status: 'all', sort: 'created_at', dir: 'desc' }
const PAGE_SIZE = 10
const ROLES: PlatformRole[] = ['super_admin', 'platform_admin', 'customer']
const STATUSES: Profile['status'][] = ['active', 'invited', 'suspended']

export default function UsersPage() {
  const { t, formatDate } = useT()
  const { values, page, set, setPage, clear, resetKey, isFiltered } = useListParams(DEFAULTS)
  const { data, isLoading, isError, refetch } = useUsers({
    search: values.q, role: values.role as 'all', status: values.status as 'all', sort: values.sort as 'name', dir: values.dir as 'asc', page, pageSize: PAGE_SIZE,
  })

  const phone = (label: string) => <span className="text-muted-foreground md:hidden">{label}: </span>
  const columns: Column<Profile>[] = [
    { key: 'name', header: t('sa.users.colName'), sortKey: 'name', cell: (p) => <PersonCell name={p.full_name} email={p.email} /> },
    { key: 'role', header: t('sa.users.colRole'), cell: (p) => <span className={cn('inline-block rounded-md border px-1.5 py-0.5 text-caption font-medium', p.platform_role === 'super_admin' && 'border-accent/50 text-primary-text')}>{t(`roles.${p.platform_role}`)}</span> },
    { key: 'status', header: t('sa.colStatus'), cell: (p) => <StatusBadge status={p.status} /> },
    { key: 'created', header: t('sa.users.colCreated'), sortKey: 'created_at', className: 'tnum text-muted-foreground', cell: (p) => <span className="tnum">{phone(t('sa.users.colCreated'))}{formatDate(p.created_at)}</span> },
    { key: 'last', header: t('sa.users.colLastSignIn'), sortKey: 'last_sign_in_at', className: 'tnum', cell: (p) => <span className="tnum">{phone(t('sa.users.colLastSignIn'))}{p.last_sign_in_at ? <><span className="md:max-xl:hidden">{formatDate(p.last_sign_in_at, true)}</span><span className="hidden md:max-xl:inline">{formatDate(p.last_sign_in_at)}</span></> : <span className="text-muted-foreground">{t('sa.users.never')}</span>}</span> },
  ]

  return (
    <>
      <PageHeader title={t('nav.users')} description={t('sa.users.description')} />
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('sa.users.searchPlaceholder')}>
        <FilterSelect label={t('sa.filters.role')} value={values.role} onChange={(role) => set({ role })}
          className="min-w-0 flex-1 sm:w-44 sm:flex-none"
          options={[{ value: 'all', label: t('sa.filters.allRoles') }, ...ROLES.map((r) => ({ value: r, label: t(`roles.${r}`) }))]} />
        <FilterSelect label={t('sa.filters.status')} value={values.status} onChange={(status) => set({ status })}
          className="min-w-0 flex-1 sm:w-44 sm:flex-none"
          options={[{ value: 'all', label: t('sa.filters.allStatuses') }, ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]} />
      </DataTableToolbar>
      <div className={cn(COMPACT_LIST, '[&_li_dl>div:nth-child(n+3)]:basis-full max-xl:[&_:is(td,th)]:px-2')}>
        <DataTable
          columns={columns} rows={data?.items} rowKey={(p) => p.id} isLoading={isLoading} isError={isError} onRetry={() => refetch()}
          sort={{ key: values.sort, dir: values.dir as 'asc' }} onSort={(s) => set({ sort: s.key, dir: s.dir })}
          rowClassName={(p) => (p.status === 'suspended' ? 'border-destructive/40 bg-destructive/5' : undefined)}
          filtered={isFiltered} onClearFilters={() => clear()}
          emptyTitle={t('sa.users.emptyTitle')} emptyDescription={t('sa.users.emptyText')}
          pagination={{ page, pageSize: PAGE_SIZE, total: data?.total ?? 0, onPageChange: setPage }}
        />
      </div>
    </>
  )
}
