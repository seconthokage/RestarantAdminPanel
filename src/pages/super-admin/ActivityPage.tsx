import { History, SearchX } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { PanelSkeleton } from '@/components/shared/Skeletons'
import { TablePagination } from '@/components/shared/TablePagination'
import { Button } from '@/components/ui/button'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { PageHeader } from '@/components/shared/PageHeader'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { useActionLabel } from '@/features/activity/ActivityLabel'
import { ActivityTimeline } from '@/features/activity/ActivityTimeline'
import { useActivity } from '@/features/activity/hooks'
import { ACTIVITY_ACTIONS, entityName, safeMetadata } from '@/features/activity/utils'
import type { ActivityListItem, ActivityPeriod } from '@/services/types'

const DEFAULTS = { q: '', action: 'all', period: 'all' }
const PAGE_SIZE = 10
const PERIODS: ActivityPeriod[] = ['all', 'today', '7d', '30d']

export default function ActivityPage() {
  const { t, formatDate } = useT()
  const actionLabel = useActionLabel()
  const { values, page, set, setPage, clear, resetKey, isFiltered } = useListParams(DEFAULTS)
  const [selected, setSelected] = useState<ActivityListItem | null>(null)
  const { data, isLoading, isError, refetch } = useActivity({ search: values.q, action: values.action, period: values.period as ActivityPeriod, page, pageSize: PAGE_SIZE })

  const entityLabel = (a: ActivityListItem) => [t(`sa.activity.entity_${a.entity_type}` as 'sa.activity.entity_restaurant'), entityName(a)].filter(Boolean).join(': ')

  const meta = selected ? safeMetadata(selected.metadata) : []

  return (
    <>
      <PageHeader title={t('nav.activity')} />
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('sa.activity.searchPlaceholder')}>
        <FilterSelect label={t('sa.activity.colAction')} value={values.action} onChange={(action) => set({ action })} className="w-full sm:w-56"
          options={[{ value: 'all', label: t('sa.activity.allActions') }, ...ACTIVITY_ACTIONS.map((a) => ({ value: a, label: actionLabel(a) }))]} />
        <FilterSelect label={t('sa.activity.period')} value={values.period} onChange={(period) => set({ period })}
          options={PERIODS.map((p) => ({ value: p, label: t(`sa.activity.period_${p}` as 'sa.activity.period_all') }))} />
      </DataTableToolbar>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : isLoading || !data ? (
        <div aria-busy="true"><PanelSkeleton rows={8} /></div>
      ) : data.items.length === 0 ? (
        isFiltered ? (
          <EmptyState icon={SearchX} title={t('sa.table.noResults')} description={t('sa.table.noResultsHint')}
            action={<Button variant="outline" onClick={() => clear()}>{t('sa.table.clearFilters')}</Button>} />
        ) : <EmptyState icon={History} title={t('sa.activity.emptyTitle')} description={t('sa.activity.emptyText')} />
      ) : (
        <>
          <ActivityTimeline items={data.items} entityLabel={entityLabel} onSelect={setSelected} />
          {data.total > 0 && <TablePagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />}
        </>
      )}
      <Sheet open={!!selected} onOpenChange={(o) => { if (!o) setSelected(null) }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{actionLabel(selected.action)}</SheetTitle>
                <SheetDescription>{selected.actor_name} · {formatDate(selected.created_at, true)}</SheetDescription>
              </SheetHeader>
              <div className="px-4">
                <dl className="mb-4 space-y-2 border-b pb-4 text-sm">
                  <div><dt className="text-caption text-muted-foreground">{t('sa.activity.colEntity')}</dt><dd className="[overflow-wrap:anywhere]">{entityLabel(selected)}</dd></div>
                  <div><dt className="text-caption text-muted-foreground">{t('common.restaurant')}</dt><dd>{selected.restaurant_name ?? '—'}</dd></div>
                </dl>
                <h3 className="mb-1 text-sm font-medium">{t('sa.activity.details')}</h3>
                {meta.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t('sa.activity.noDetails')}</p>
                ) : (
                  <dl>
                    {meta.map(([k, v]) => (
                      <div key={k} className="border-b py-2 text-sm last:border-0">
                        <dt className="text-xs text-muted-foreground">{k}</dt>
                        <dd className="break-words">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}
