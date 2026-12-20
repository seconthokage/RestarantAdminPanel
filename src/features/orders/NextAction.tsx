import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useRestaurantPerms } from '@/features/restaurant/hooks'
import { useT } from '@/hooks/useT'
import type { OrderStatus, OrderType } from '@/types/db'
import { useUpdateOrderStatus } from './hooks'
import { allowedNextStatuses, primaryNext } from './policy'

const LABEL = { accepted: 'o.action.accepted', preparing: 'o.action.preparing', ready: 'o.action.ready', served: 'o.action.served', completed: 'o.action.completed' } as const

/** The one next step for an order, as a single button (nothing when the actor may not take it). Same rules as the order sheet. */
export function NextAction({ order }: { order: { id: string; status: OrderStatus; type: OrderType } }) {
  const { t } = useT()
  const { can } = useRestaurantPerms()
  const update = useUpdateOrderStatus()
  const perms = ['orders.manage', 'kitchen.update'].filter((p) => can(p as 'orders.manage'))
  const next = primaryNext(order)
  if (!next || !(next in LABEL) || !allowedNextStatuses(order, perms).includes(next)) return null
  return (
    <Button size="sm" variant="outline" disabled={update.isPending} onClick={() => update.mutate({ id: order.id, next })}>
      {t(LABEL[next as keyof typeof LABEL])}<ChevronRight />
    </Button>
  )
}
