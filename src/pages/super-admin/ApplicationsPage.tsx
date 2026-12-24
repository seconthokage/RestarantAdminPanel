import { CircleCheck, SearchX } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { PageHeader } from '@/components/shared/PageHeader'
import { PanelSkeleton } from '@/components/shared/Skeletons'
import { TablePagination } from '@/components/shared/TablePagination'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { InviteLinkPanel } from '@/features/administrators/InviteLinkPanel'
import { INVITE_TTL_DAYS } from '@/features/administrators/schemas'
import { AgeLabel } from '@/features/applications/AgeLabel'
import { ApplicationDetail } from '@/features/applications/ApplicationDetail'
import { useApplicationCounts, useApplications, useApproveApplication, useRejectApplication } from '@/features/applications/hooks'
import { cn } from '@/lib/utils'
import type { RestaurantApplication } from '@/types/db'

const DEFAULTS = { tab: 'pending', q: '' }
const PAGE_SIZE = 10
const TABS = ['pending', 'approved', 'rejected'] as const
const isWide = () => window.matchMedia('(min-width: 1024px)').matches

/** Review queue: the list keeps its place on the left, one application is read and decided on the right (a sheet below lg). */
export default function ApplicationsPage() {
  const { t, formatNumber, formatDate } = useT()
  const { values, page, set, setPage, clear, resetKey, isFiltered } = useListParams(DEFAULTS)
  const tab = (TABS as readonly string[]).includes(values.tab) ? (values.tab as (typeof TABS)[number]) : 'pending'
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  // The target is pinned when the dialog opens, so a background refetch can never retarget a decision.
  const [confirm, setConfirm] = useState<{ mode: 'approve' | 'reject'; app: RestaurantApplication } | null>(null)
  const [approved, setApproved] = useState<{ name: string; email: string; url: string } | null>(null)
  const counts = useApplicationCounts()
  const { data, isLoading, isError, refetch } = useApplications({ status: tab, search: values.q, page, pageSize: PAGE_SIZE })
  const approve = useApproveApplication()
  const reject = useRejectApplication()

  const items = data?.items
  const current = items?.find((a) => a.id === selectedId) ?? items?.[0]
  if (current && current.id !== selectedId) setSelectedId(current.id)

  const open = (a: RestaurantApplication) => { setSelectedId(a.id); if (!isWide()) setSheetOpen(true) }

  /** After a decision, move on to the neighbour so the reviewer keeps their place in the queue. */
  const decide = async (app: RestaurantApplication, run: () => Promise<unknown>) => {
    const i = items?.findIndex((a) => a.id === app.id) ?? -1
    const next = i >= 0 ? (items![i + 1] ?? items![i - 1]) : undefined
    await run()
    setSelectedId(next?.id ?? null)
    setSheetOpen(false)
  }

  const actions = (app: RestaurantApplication) => (
    <>
      <Button className="h-10 flex-1" onClick={() => setConfirm({ mode: 'approve', app })}>{t('sa.applications.approve')}</Button>
      <Button className="h-10 flex-1" variant="outline" onClick={() => setConfirm({ mode: 'reject', app })}>{t('sa.applications.reject')}</Button>
    </>
  )

  const queue = () => {
    if (isError) return <ErrorState onRetry={() => refetch()} />
    if (isLoading || !items) return <div aria-busy="true"><PanelSkeleton rows={6} /></div>
    if (items.length === 0) {
      return isFiltered && values.q !== '' ? (
        <EmptyState icon={SearchX} title={t('sa.table.noResults')} description={t('sa.table.noResultsHint')}
          action={<Button variant="outline" onClick={() => clear(['tab'])}>{t('sa.table.clearFilters')}</Button>} />
      ) : <EmptyState title={t(`sa.applications.empty_${tab}`)} description={t('sa.applications.emptyText')} />
    }
    return (
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <div className="min-w-0">
          <Card className="gap-0 py-0">
            <ul className="divide-y" aria-label={t('ds.apps.queue')}>
              {items.map((a, i) => {
                const active = a.id === current?.id
                return (
                  <li key={a.id} className="rise" style={{ '--i': i } as React.CSSProperties}>
                    <button type="button" onClick={() => open(a)} aria-label={a.restaurant_name} aria-current={active || undefined}
                      className={cn('block w-full px-4 py-3 text-left outline-none hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', active && 'lg:bg-accent/10 lg:hover:bg-accent/10')}>
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={cn('min-w-0 truncate text-sm font-semibold', active && 'lg:text-primary-text')}>{a.restaurant_name}</span>
                        {a.status === 'pending'
                          ? <AgeLabel since={a.created_at} />
                          : <span className="tnum shrink-0 text-caption text-muted-foreground">{formatDate(a.reviewed_at ?? a.created_at)}</span>}
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-muted-foreground">{a.owner_name}</span>
                      <span className="block truncate text-caption text-muted-foreground">{a.city} · {a.category}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Card>
          {data.total > 0 && <TablePagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />}
        </div>

        {current && (
          <Card className="sticky top-20 hidden gap-0 py-0 lg:flex">
            <section aria-label={t('sa.applications.details')}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
                <h2 className="min-w-0 text-display [overflow-wrap:anywhere]">{current.restaurant_name}</h2>
                {current.status === 'pending' && <div className="flex w-full gap-2 xl:w-72">{actions(current)}</div>}
              </div>
              <div key={current.id} className="rise p-5"><ApplicationDetail application={current} /></div>
            </section>
          </Card>
        )}
      </div>
    )
  }

  return (
    <>
      <PageHeader title={t('nav.applications')} />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs value={tab} onValueChange={(v) => set({ tab: String(v) })}>
          <TabsList className="w-full sm:w-fit">
            {TABS.map((s) => (
              <TabsTrigger key={s} value={s} className="sm:px-3">
                {t(`status.${s}`)}
                <span className={cn('tnum rounded-full px-1.5 text-caption', s === 'pending' && !!counts.data?.pending ? 'bg-accent text-accent-foreground' : 'text-muted-foreground')}>
                  {counts.data ? formatNumber(counts.data[s]) : '·'}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="[&>div]:mb-0">
          <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('sa.applications.searchPlaceholder')} />
        </div>
      </div>

      {queue()}

      <Sheet open={sheetOpen && !!current} onOpenChange={setSheetOpen}>
        <SheetContent className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          {current && (
            <>
              <SheetHeader className="border-b pr-14">
                <SheetTitle className="text-display [overflow-wrap:anywhere]">{current.restaurant_name}</SheetTitle>
                <SheetDescription className="sr-only">{t('sa.applications.details')}</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto p-4"><ApplicationDetail application={current} /></div>
              {current.status === 'pending' && <SheetFooter className="flex-row border-t">{actions(current)}</SheetFooter>}
            </>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirm?.mode === 'approve'} onOpenChange={(o) => !o && setConfirm(null)}
        title={t('sa.applications.approveTitle', { name: confirm?.app.restaurant_name ?? '' })} description={t('sa.applications.approveText')}
        confirmLabel={t('sa.applications.approve')}
        onConfirm={() => decide(confirm!.app, async () => {
          const r = await approve.mutateAsync(confirm!.app.id)
          setApproved({ name: r.restaurant.name, email: r.invitation.email, url: r.inviteUrl })
        })}
      />
      <ConfirmDialog
        open={confirm?.mode === 'reject'} onOpenChange={(o) => !o && setConfirm(null)} destructive requireReason
        title={t('sa.applications.rejectTitle', { name: confirm?.app.restaurant_name ?? '' })} description={t('sa.applications.rejectText')}
        confirmLabel={t('sa.applications.reject')}
        onConfirm={(reason) => decide(confirm!.app, () => reject.mutateAsync({ id: confirm!.app.id, reason }))}
      />
      {/* A stray click outside must not throw away a link that is shown only once. */}
      <Dialog open={!!approved} disablePointerDismissal onOpenChange={(o) => { if (!o) setApproved(null) }}>
        <DialogContent className="sm:max-w-lg [&>[data-slot=dialog-close]]:pointer-coarse:size-11">
          <DialogHeader>
            <DialogTitle className="flex items-start gap-2 pr-8 leading-snug [overflow-wrap:anywhere]">
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{t('sa.applications.linkTitle', { name: approved?.name ?? '' })}
            </DialogTitle>
            <DialogDescription>{t('sa.applications.linkText', { days: INVITE_TTL_DAYS })}</DialogDescription>
          </DialogHeader>
          {approved && <div className="-mx-4 -mb-4 min-w-0"><InviteLinkPanel url={approved.url} email={approved.email} onDone={() => setApproved(null)} /></div>}
        </DialogContent>
      </Dialog>
    </>
  )
}
