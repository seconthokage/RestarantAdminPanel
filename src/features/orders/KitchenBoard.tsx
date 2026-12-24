import { AlarmClock, Clock, CookingPot, Hourglass, MessageSquareWarning, PackageCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EmptyState } from '@/components/shared/EmptyState'
import { QueryError } from '@/components/shared/QueryError'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useRestaurantPerms } from '@/features/restaurant/hooks'
import { OrderStatusBadge } from '@/features/restaurant/OrderStatusBadge'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { OrderDetail } from '@/services/types'
import type { OrderStatus } from '@/types/db'
import { useKitchenOrders, useNow, useUpdateOrderStatus } from './hooks'
import { allowedNextStatuses, primaryNext } from './policy'

const WARN_MIN = 15
const LATE_MIN = 25
type Col = 'queue' | 'preparing' | 'ready'
const COLS: { id: Col; statuses: OrderStatus[]; icon: typeof Clock }[] = [
  { id: 'queue', statuses: ['new', 'accepted'], icon: Hourglass },
  { id: 'preparing', statuses: ['preparing'], icon: CookingPot },
  { id: 'ready', statuses: ['ready'], icon: PackageCheck },
]
const ACTION: Partial<Record<OrderStatus, 'o.action.accepted' | 'o.action.preparing' | 'o.action.ready' | 'o.action.served' | 'o.action.completed'>> = {
  accepted: 'o.action.accepted', preparing: 'o.action.preparing', ready: 'o.action.ready', served: 'o.action.served', completed: 'o.action.completed',
}

function Elapsed({ minutes }: { minutes: number }) {
  const { t } = useT()
  const late = minutes >= LATE_MIN
  const warn = minutes >= WARN_MIN
  const Icon = late ? AlarmClock : Clock
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xl font-bold tnum', late ? 'bg-destructive/15 text-destructive' : warn ? 'bg-accent text-accent-foreground' : 'bg-muted text-foreground')}>
      <Icon className="size-5" aria-hidden />
      {t('o.kitchen.minutes', { n: minutes })}
      {warn && <span className="text-sm font-medium">{late ? t('o.kitchen.late') : t('o.kitchen.slow')}</span>}
    </span>
  )
}

const orderPlace = (t: ReturnType<typeof useT>['t'], o: OrderDetail) => (o.type === 'dine_in' ? (o.table_name ?? t('o.type.dine_in')) : t('o.type.delivery'))
const minutesSince = (now: number, at: string) => Math.max(0, Math.floor((now - new Date(at).getTime()) / 60_000))
/** The big button: the next step, only when this person may take it. */
function mainAction(o: OrderDetail, perms: string[]) {
  const next = primaryNext(o)
  return next && ACTION[next] && allowedNextStatuses(o, perms).includes(next) ? next : null
}

function NewFlag() {
  const { t } = useT()
  return <span className="rounded-lg bg-accent px-2.5 py-1 text-base font-bold text-accent-foreground">{t('o.status.new')}</span>
}

function Lines({ o, large }: { o: OrderDetail; large?: boolean }) {
  return (
    <>
      <ul className={large ? 'divide-y' : 'mt-3 space-y-2'}>
        {o.items.map((i) => (
          <li key={i.id} className={large ? 'py-3 text-2xl leading-snug [overflow-wrap:anywhere]' : 'text-xl leading-snug'}>
            <span className="tnum font-bold">{i.quantity}×</span> {i.name_snapshot}
            {i.notes && <div className={cn('mt-1 flex items-start gap-1.5 rounded-md bg-accent px-2 py-1 text-accent-foreground', large ? 'text-xl' : 'text-base')}><MessageSquareWarning className="mt-0.5 size-4 shrink-0" aria-hidden />{i.notes}</div>}
          </li>
        ))}
      </ul>
      {o.notes && <div className={cn('mt-3 flex items-start gap-1.5 rounded-md bg-accent px-2 py-1.5 font-medium text-accent-foreground [overflow-wrap:anywhere]', large ? 'text-xl' : 'text-base')}><MessageSquareWarning className="mt-0.5 size-4 shrink-0" aria-hidden />{o.notes}</div>}
    </>
  )
}

/** Everything about one ticket, readable from across the kitchen. */
function KitchenDetail({ o, now, perms, busy, onAct }: { o: OrderDetail; now: number; perms: string[]; busy: boolean; onAct: (o: OrderDetail, s: OrderStatus) => void }) {
  const { t, formatDate } = useT()
  const main = mainAction(o, perms)
  return (
    <>
      <DialogHeader className="pr-12">
        <DialogTitle className="tnum text-4xl font-bold text-primary-text">#{o.number}</DialogTitle>
        <DialogDescription className="text-2xl font-semibold text-foreground">{orderPlace(t, o)}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-center gap-2">
        {o.status === 'new' ? <NewFlag /> : <OrderStatusBadge status={o.status} />}
        <Elapsed minutes={minutesSince(now, o.created_at)} />
        <span className="tnum text-base text-muted-foreground">{formatDate(o.created_at, true)}</span>
      </div>
      <div className="min-h-0 overflow-y-auto"><Lines o={o} large /></div>
      {main ? (
        <Button className="h-16 w-full text-xl font-semibold" disabled={busy} onClick={() => onAct(o, main)}>{t(ACTION[main]!)}</Button>
      ) : (
        <p className="text-base text-muted-foreground">{o.status === 'new' ? t('o.kitchen.waitingAccept') : o.status === 'ready' ? t('o.kitchen.waitingPickup') : ''}</p>
      )}
    </>
  )
}

function KitchenCard({ o, now, perms, busy, fading, onAct, onOpen }: { o: OrderDetail; now: number; perms: string[]; busy: boolean; fading?: boolean; onAct: (o: OrderDetail, s: OrderStatus) => void; onOpen: (id: string) => void }) {
  const { t } = useT()
  const minutes = minutesSince(now, o.created_at)
  const main = mainAction(o, perms)
  return (
    <article
      aria-label={t('o.orders.orderNo', { n: o.number })}
      className={cn('rise relative rounded-2xl border bg-card p-4 text-card-foreground', minutes >= LATE_MIN ? 'border-destructive/60 bg-destructive/5' : minutes >= WARN_MIN && 'border-warning/50', o.status === 'new' && 'border-accent ring-2 ring-accent', fading && 'pointer-events-none animate-out fade-out duration-1000 fill-mode-forwards motion-reduce:hidden')}
    >
      {/* Covers the whole ticket, so a tap anywhere opens it; the action button sits above. */}
      <button type="button" className="absolute inset-0 cursor-pointer rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring" aria-label={t('o.kitchen.open', { n: o.number })} onClick={() => onOpen(o.id)} />
      <header className="flex items-start justify-between gap-2">
        <div>
          <div className="tnum text-4xl font-bold tracking-tight text-primary-text">#{o.number}</div>
          <div className="text-lg font-medium">{orderPlace(t, o)}</div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Elapsed minutes={minutes} />
          {o.status === 'new' && <NewFlag />}
        </div>
      </header>
      <Lines o={o} />
      {main ? (
        <Button className="relative z-10 mt-4 h-16 w-full text-xl font-semibold" disabled={busy} onClick={() => onAct(o, main)}>{t(ACTION[main]!)}</Button>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">{o.status === 'new' ? t('o.kitchen.waitingAccept') : o.status === 'ready' ? t('o.kitchen.waitingPickup') : ''}</p>
      )}
    </article>
  )
}

export function KitchenBoard() {
  const { t } = useT()
  const { data, isLoading, error, refetch } = useKitchenOrders()
  const { can } = useRestaurantPerms()
  const update = useUpdateOrderStatus()
  const now = useNow(30_000)
  const [tab, setTab] = useState<Col>('queue')
  const [openId, setOpenId] = useState<string | null>(null)
  const perms = ['orders.manage', 'kitchen.update'].filter((p) => can(p as 'orders.manage'))

  // "Ready" cards fade out once the order is served / completed (it disappears from the board query).
  const prev = useRef<Map<string, OrderDetail>>(new Map())
  const [fading, setFading] = useState<OrderDetail[]>([])
  useEffect(() => {
    if (!data) return
    const cur = new Set(data.map((o) => o.id))
    const gone = [...prev.current.values()].filter((o) => !cur.has(o.id) && o.status === 'ready')
    prev.current = new Map(data.map((o) => [o.id, o]))
    if (!gone.length) return
    setFading((f) => [...f, ...gone])
    const id = setTimeout(() => setFading((f) => f.filter((x) => !gone.includes(x))), 1100)
    return () => clearTimeout(id)
  }, [data])

  if (error) return <QueryError error={error} onRetry={() => refetch()} />
  if (isLoading || !data) {
    return <div className="grid gap-4 lg:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-72 rounded-xl" />)}</div>
  }
  const act = (o: OrderDetail, s: OrderStatus) => update.mutate({ id: o.id, next: s })
  const listOf = (c: (typeof COLS)[number]) => data.filter((o) => c.statuses.includes(o.status))
  const body = (c: (typeof COLS)[number]) => {
    const rows = listOf(c)
    const ghosts = c.id === 'ready' ? fading : []
    if (!rows.length && !ghosts.length) return <EmptyState icon={c.icon} title={t(`o.kitchen.empty_${c.id}`)} />
    return (
      <div className="space-y-3">
        {rows.map((o) => <KitchenCard key={o.id} o={o} now={now} perms={perms} busy={update.isPending} onAct={act} onOpen={setOpenId} />)}
        {ghosts.map((o) => <KitchenCard key={`g-${o.id}`} o={o} now={now} perms={perms} busy fading onAct={act} onOpen={setOpenId} />)}
      </div>
    )
  }
  const opened = data.find((o) => o.id === openId)
  const title = (c: (typeof COLS)[number]) => <>{t(`o.kitchen.col_${c.id}`)} <span className="tnum opacity-70">({listOf(c).length})</span></>

  return (
    <>
      <div className="hidden items-start gap-4 lg:grid lg:grid-cols-3">
        {COLS.map((c) => (
          <section key={c.id} aria-label={t(`o.kitchen.col_${c.id}`)} className="space-y-3 lg:-mx-1">
            <h2 className="flex items-center gap-2 rounded-xl bg-sunken px-3 py-2.5 text-xl font-semibold"><c.icon className="size-5 text-primary-text" aria-hidden />{title(c)}</h2>
            {body(c)}
          </section>
        ))}
      </div>
      <div className="lg:hidden">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Col)} className="mb-3">
          <TabsList className="h-auto w-full group-data-horizontal/tabs:h-auto">
            {COLS.map((c) => <TabsTrigger key={c.id} value={c.id} className="min-h-11 flex-1 text-base whitespace-normal">{title(c)}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        {body(COLS.find((c) => c.id === tab)!)}
      </div>
      <Dialog open={!!openId} onOpenChange={(v) => { if (!v) setOpenId(null) }}>
        <DialogContent className="flex max-h-[92dvh] max-w-[calc(100%-1rem)] flex-col p-4 sm:max-w-2xl sm:p-6 [&>[data-slot=dialog-close]]:size-11">
          {opened ? <KitchenDetail o={opened} now={now} perms={perms} busy={update.isPending} onAct={act} /> : (
            <>
              <DialogTitle className="sr-only">{t('rnav.kitchen')}</DialogTitle>
              <EmptyState icon={PackageCheck} title={t('o.kitchen.gone')} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
