import { AlarmClock, Clock, CookingPot, Hourglass, MessageSquareWarning, PackageCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EmptyState } from '@/components/shared/EmptyState'
import { QueryError } from '@/components/shared/QueryError'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useRestaurantPerms } from '@/features/restaurant/hooks'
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

function KitchenCard({ o, now, perms, busy, fading, onAct }: { o: OrderDetail; now: number; perms: string[]; busy: boolean; fading?: boolean; onAct: (o: OrderDetail, s: OrderStatus) => void }) {
  const { t } = useT()
  const minutes = Math.max(0, Math.floor((now - new Date(o.created_at).getTime()) / 60_000))
  const main = primaryNext(o)
  const canMain = !!main && allowedNextStatuses(o, perms).includes(main) && !!ACTION[main]
  return (
    <article
      aria-label={t('o.orders.orderNo', { n: o.number })}
      className={cn('rise rounded-2xl border bg-card p-4 text-card-foreground', minutes >= LATE_MIN ? 'border-destructive/60 bg-destructive/5' : minutes >= WARN_MIN && 'border-warning/50', fading && 'pointer-events-none animate-out fade-out duration-1000 fill-mode-forwards motion-reduce:hidden')}
    >
      <header className="flex items-start justify-between gap-2">
        <div>
          <div className="tnum text-4xl font-bold tracking-tight text-primary-text">#{o.number}</div>
          <div className="text-lg font-medium">{o.type === 'dine_in' ? (o.table_name ?? t('o.type.dine_in')) : t('o.type.delivery')}</div>
        </div>
        <Elapsed minutes={minutes} />
      </header>
      <ul className="mt-3 space-y-2">
        {o.items.map((i) => (
          <li key={i.id} className="text-xl leading-snug">
            <span className="tnum font-bold">{i.quantity}×</span> {i.name_snapshot}
            {i.notes && <div className="mt-1 flex items-start gap-1.5 rounded-md bg-accent px-2 py-1 text-base text-accent-foreground"><MessageSquareWarning className="mt-0.5 size-4 shrink-0" aria-hidden />{i.notes}</div>}
          </li>
        ))}
      </ul>
      {o.notes && <div className="mt-3 flex items-start gap-1.5 rounded-md bg-accent px-2 py-1.5 text-base font-medium text-accent-foreground"><MessageSquareWarning className="mt-0.5 size-4 shrink-0" aria-hidden />{o.notes}</div>}
      {canMain && main ? (
        <Button className="mt-4 h-16 w-full text-xl font-semibold" disabled={busy} onClick={() => onAct(o, main)}>{t(ACTION[main]!)}</Button>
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
        {rows.map((o) => <KitchenCard key={o.id} o={o} now={now} perms={perms} busy={update.isPending} onAct={act} />)}
        {ghosts.map((o) => <KitchenCard key={`g-${o.id}`} o={o} now={now} perms={perms} busy fading onAct={act} />)}
      </div>
    )
  }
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
          <TabsList className="w-full">
            {COLS.map((c) => <TabsTrigger key={c.id} value={c.id} className="flex-1 text-base">{title(c)}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        {body(COLS.find((c) => c.id === tab)!)}
      </div>
    </>
  )
}
