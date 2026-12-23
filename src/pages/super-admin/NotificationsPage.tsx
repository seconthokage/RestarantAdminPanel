import { toastError } from '@/lib/errors'
import { BellOff, CheckCheck, ChevronRight, CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { PageHeader } from '@/components/shared/PageHeader'
import { PanelSkeleton } from '@/components/shared/Skeletons'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useT } from '@/hooks/useT'
import { useMarkAllRead, useMarkRead, useNotifications } from '@/features/notifications/hooks'
import { cn } from '@/lib/utils'
import type { Notification } from '@/types/db'

const TYPES: Record<Notification['type'], [LucideIcon, string]> = {
  info: [Info, 'bg-info/10 text-info'],
  success: [CircleCheck, 'bg-success/10 text-success'],
  warning: [TriangleAlert, 'bg-warning/10 text-warning'],
  danger: [CircleAlert, 'bg-destructive/10 text-destructive'],
}

export default function NotificationsPage() {
  const { t, formatDate } = useT()
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const filter = sp.get('filter') === 'unread' ? 'unread' : 'all'
  const { data, isLoading, isError, refetch } = useNotifications()
  const markRead = useMarkRead()
  const markAll = useMarkAllRead()

  const unreadCount = data?.filter((n) => !n.read_at).length ?? 0
  const items = (data ?? []).filter((n) => filter === 'all' || !n.read_at)
  const startOfToday = new Date().setHours(0, 0, 0, 0)
  const today = items.filter((n) => new Date(n.created_at).getTime() >= startOfToday)
  const earlier = items.filter((n) => new Date(n.created_at).getTime() < startOfToday)

  const open = (n: Notification) => {
    if (!n.read_at) markRead.mutate(n.id, { onError: (e) => toastError(t, e) })
    if (n.link) nav(n.link)
  }

  const group = (title: string, list: Notification[]) => list.length > 0 && (
    <section aria-label={title} className="mb-6">
      <h2 className="mb-2 text-label text-muted-foreground">{title}</h2>
      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {list.map((n, i) => {
            const [Icon, tone] = TYPES[n.type]
            return (
              <li key={n.id} className="rise" style={{ '--i': i } as React.CSSProperties}>
                <button type="button" onClick={() => open(n)}
                  className={cn('flex w-full items-start gap-3 px-4 py-3.5 text-left outline-none hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5', !n.read_at && 'bg-accent/5')}>
                  <span aria-hidden className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', tone)}><Icon className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className={cn('block text-sm [overflow-wrap:anywhere]', n.read_at ? 'text-muted-foreground' : 'font-semibold')}>
                      {!n.read_at && <span className="sr-only">{t('sa.notifications.unread')}: </span>}{n.title}
                    </span>
                    <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">{n.body}</span>
                    <time dateTime={n.created_at} className="tnum mt-1 block text-caption text-muted-foreground">{formatDate(n.created_at, true)}</time>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 self-center">
                    {!n.read_at && <span className="size-2 rounded-full bg-accent" aria-hidden />}
                    {n.link && <ChevronRight className="size-4 text-muted-foreground" aria-hidden />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Card>
    </section>
  )

  return (
    <div className="max-w-3xl">
      <PageHeader title={t('nav.notifications')}
        actions={unreadCount > 0 && (
          <Button variant="outline" disabled={markAll.isPending} onClick={() => markAll.mutate()}><CheckCheck /> {t('sa.notifications.markAll')}</Button>
        )} />
      <Tabs value={filter} onValueChange={(v) => setSp(v === 'unread' ? { filter: 'unread' } : {}, { replace: true })} className="mb-4">
        <TabsList>
          <TabsTrigger value="all">{t('sa.notifications.all')}</TabsTrigger>
          <TabsTrigger value="unread">{t('sa.notifications.unreadTab')} <span className={cn('tnum rounded-full px-1.5 text-caption', unreadCount > 0 ? 'bg-accent text-accent-foreground' : 'text-muted-foreground')}>{unreadCount}</span></TabsTrigger>
        </TabsList>
      </Tabs>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : isLoading ? (
        <div aria-busy="true"><PanelSkeleton rows={6} /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={BellOff} title={filter === 'unread' ? t('sa.notifications.emptyUnreadTitle') : t('sa.notifications.emptyTitle')} description={filter === 'unread' ? t('sa.notifications.emptyUnreadText') : t('sa.notifications.emptyText')}
          action={filter === 'unread' ? <Button variant="outline" onClick={() => setSp({}, { replace: true })}>{t('sa.notifications.showAll')}</Button> : undefined} />
      ) : (
        <>
          {group(t('sa.notifications.today'), today)}
          {group(t('sa.notifications.earlier'), earlier)}
        </>
      )}
    </div>
  )
}
