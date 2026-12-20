import { Check, Clock, MapPin, Phone, User } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useRestaurantPerms } from '@/features/restaurant/hooks'
import { OrderStatusBadge } from '@/features/restaurant/OrderStatusBadge'
import { useT } from '@/hooks/useT'
import type { OrderStatus } from '@/types/db'
import { useOrder, useUpdateOrderStatus } from './hooks'
import { allowedNextStatuses, primaryNext } from './policy'

const ACTION_LABEL: Partial<Record<OrderStatus, 'o.action.accepted' | 'o.action.preparing' | 'o.action.ready' | 'o.action.served' | 'o.action.completed'>> = {
  accepted: 'o.action.accepted', preparing: 'o.action.preparing', ready: 'o.action.ready', served: 'o.action.served', completed: 'o.action.completed',
}

export function OrderSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t, formatMoney, formatDate } = useT()
  const { data: o, isLoading, isError, refetch } = useOrder(id)
  const { can } = useRestaurantPerms()
  const update = useUpdateOrderStatus()
  const [cancelling, setCancelling] = useState(false)
  const perms = ['orders.manage', 'kitchen.update'].filter((p) => can(p as 'orders.manage'))
  const next = o ? allowedNextStatuses(o, perms) : []
  const main = o ? primaryNext(o) : null
  const canMain = !!main && next.includes(main)

  return (
    <Sheet open={!!id} onOpenChange={(v) => { if (!v) onClose() }}>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{o ? t('o.orders.orderNo', { n: o.number }) : t('rnav.orders')}</SheetTitle>
          <SheetDescription>{o ? formatDate(o.created_at, true) : ''}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
          {isError && <ErrorState onRetry={() => refetch()} />}
          {isLoading && <div className="space-y-3" aria-busy="true"><Skeleton className="h-6 w-40" /><Skeleton className="h-32 w-full" /><Skeleton className="h-24 w-full" /></div>}
          {o && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <OrderStatusBadge status={o.status} />
                <span className="text-sm text-muted-foreground">{t(`o.type.${o.type}`)}{o.table_name ? ` · ${o.table_name}` : ''}</span>
              </div>
              <dl className="space-y-1.5 text-sm">
                <div className="flex items-center gap-2"><User className="size-4 text-muted-foreground" aria-hidden /><dt className="sr-only">{t('o.orders.customer')}</dt><dd>{o.customer_name}</dd></div>
                {o.customer_phone && <div className="flex items-center gap-2"><Phone className="size-4 text-muted-foreground" aria-hidden /><dt className="sr-only">{t('o.orders.phone')}</dt><dd className="tnum">{o.customer_phone}</dd></div>}
                {o.delivery_address && <div className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden /><dt className="sr-only">{t('o.orders.address')}</dt><dd>{o.delivery_address}{o.delivery_instructions ? ` (${o.delivery_instructions})` : ''}</dd></div>}
              </dl>
              {o.notes && <p className="rounded-lg border bg-accent px-3 py-2 text-sm text-accent-foreground"><span className="font-medium">{t('o.orders.notes')}:</span> {o.notes}</p>}
              {o.cancel_reason && <p className="rounded-lg border px-3 py-2 text-sm"><span className="font-medium">{t('o.orders.cancelReason')}:</span> {o.cancel_reason}</p>}

              <section>
                <h3 className="mb-2 text-sm font-semibold">{t('o.orders.items')}</h3>
                <ul className="divide-y rounded-lg border">
                  {o.items.map((i) => (
                    <li key={i.id} className="flex items-start gap-3 px-3 py-2.5 text-sm">
                      <span className="tnum w-8 shrink-0 font-semibold">{i.quantity}×</span>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{i.name_snapshot}</div>
                        {i.notes && <div className="text-xs text-accent-foreground">{i.notes}</div>}
                      </div>
                      <span className="tnum shrink-0">{formatMoney(i.unit_price * i.quantity)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="tnum mt-3 space-y-1 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">{t('o.orders.subtotal')}</dt><dd>{formatMoney(o.subtotal)}</dd></div>
                  {o.discount > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">{t('o.orders.discount')}</dt><dd>−{formatMoney(o.discount)}</dd></div>}
                  {o.delivery_fee > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">{t('o.orders.deliveryFee')}</dt><dd>{formatMoney(o.delivery_fee)}</dd></div>}
                  <div className="flex justify-between text-base font-semibold"><dt>{t('o.orders.total')}</dt><dd>{formatMoney(o.total)}</dd></div>
                </dl>
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold">{t('o.orders.timeline')}</h3>
                <ol className="space-y-2">
                  {o.status_history.map((h, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm">
                      {i === o.status_history.length - 1 ? <Check className="size-4 text-success" aria-hidden /> : <Clock className="size-4 text-muted-foreground" aria-hidden />}
                      <span className="font-medium">{t(`o.status.${h.status}`)}</span>
                      <span className="tnum text-muted-foreground">{formatDate(h.at, true)}</span>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}
        </div>
        {o && next.length > 0 && (
          <SheetFooter className="flex-row justify-end gap-2">
            {next.includes('cancelled') && (
              <Button variant="outline" disabled={update.isPending} onClick={() => setCancelling(true)}>{t('o.action.cancel')}</Button>
            )}
            {canMain && main && ACTION_LABEL[main] && (
              <Button disabled={update.isPending} onClick={() => update.mutate({ id: o.id, next: main })}>{t(ACTION_LABEL[main]!)}</Button>
            )}
          </SheetFooter>
        )}
        {o && (
          <ConfirmDialog
            open={cancelling} onOpenChange={setCancelling} destructive requireReason
            title={t('o.orders.cancelTitle', { n: o.number })} description={t('o.orders.cancelText')} confirmLabel={t('o.action.cancel')}
            onConfirm={(reason) => update.mutateAsync({ id: o.id, next: 'cancelled', reason })}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}
