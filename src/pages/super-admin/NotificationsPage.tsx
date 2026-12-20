import { toastError } from '@/lib/errors'
import { BellOff, CheckCheck } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useT } from '@/hooks/useT'
import { useMarkAllRead, useMarkRead, useNotifications } from '@/features/notifications/hooks'
import { cn } from '@/lib/utils'
import type { Notification } from '@/types/db'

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
      <h2 className="mb-2 text-sm font-medium text-muted-foreground">{title}</h2>
      <ul className="divide-y rounded-xl border">
        {list.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => open(n)} className="flex w-full items-start gap-3 p-3 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-info')} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className={cn('block text-sm', n.read_at ? 'text-muted-foreground' : 'font-semibold')}>
                  {!n.read_at && <span className="sr-only">{t('sa.notifications.unread')}: </span>}{n.title}
                </span>
                <span className="block text-sm text-muted-foreground">{n.body}</span>
              </span>
              <time dateTime={n.created_at} className="tnum shrink-0 text-xs text-muted-foreground">{formatDate(n.created_at, true)}</time>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )

  return (
    <>
      <PageHeader title={t('nav.notifications')}
        actions={unreadCount > 0 && (
          <Button variant="outline" disabled={markAll.isPending} onClick={() => markAll.mutate()}><CheckCheck /> {t('sa.notifications.markAll')}</Button>
        )} />
      <Tabs value={filter} onValueChange={(v) => setSp(v === 'unread' ? { filter: 'unread' } : {}, { replace: true })} className="mb-4">
        <TabsList>
          <TabsTrigger value="all">{t('sa.notifications.all')}</TabsTrigger>
          <TabsTrigger value="unread">{t('sa.notifications.unreadTab')} <span className="tnum text-xs">{unreadCount}</span></TabsTrigger>
        </TabsList>
      </Tabs>
      {isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="space-y-2" aria-busy="true">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={BellOff} title={filter === 'unread' ? t('sa.notifications.emptyUnreadTitle') : t('sa.notifications.emptyTitle')} description={filter === 'unread' ? t('sa.notifications.emptyUnreadText') : t('sa.notifications.emptyText')}
          action={filter === 'unread' ? <Button variant="outline" onClick={() => setSp({}, { replace: true })}>{t('sa.notifications.showAll')}</Button> : undefined} />
      ) : (
        <>
          {group(t('sa.notifications.today'), today)}
          {group(t('sa.notifications.earlier'), earlier)}
        </>
      )}
    </>
  )
}
