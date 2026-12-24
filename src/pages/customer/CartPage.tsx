import { Trash2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ListSkeleton, pageTitle, panel } from '@/features/customer/Bits'
import { DishLine } from '@/features/customer/DishLine'
import { useCartPricing, useDocTitle } from '@/features/customer/hooks'
import { nextOpening } from '@/features/customer/hours'
import { opensText } from '@/features/customer/messages'
import { bestPromotion } from '@/features/promotions/policy'
import { QtyStepper } from '@/features/customer/QtyStepper'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { resolveOrderType, useCartStore } from '@/stores/cart'

export default function CartPage() {
  const { t, formatMoney } = useT()
  const navigate = useNavigate()
  useDocTitle(t('c.cart.title'))
  const { slug, lines, menu, restaurant, items, subtotal, hasUnavailable, promotions } = useCartPricing()
  const name = useCartStore((s) => s.restaurantName)
  const tableName = useCartStore((s) => s.tableName)
  const chosenType = useCartStore((s) => s.type)
  const hasTable = useCartStore((s) => !!s.tableId)
  const { setQuantity, setNotes, remove, clear } = useCartStore.getState()

  if (!slug || lines.length === 0) {
    return (
      <div className="grid items-center gap-8 py-6 sm:grid-cols-2 sm:py-12">
        <div>
          <h1 className={pageTitle}>{t('c.cart.empty')}</h1>
          <p className="mt-3 text-muted-foreground">{t('c.cart.emptyHint')}</p>
          <Link to="/restaurants" className={cn(buttonVariants(), 'mt-6 h-12 rounded-full px-6 text-base font-semibold')}>{t('c.cart.toRestaurants')}</Link>
        </div>
        <img src="/food/dasturxon.webp" alt="" width={960} height={653} className="aspect-[4/3] w-full rounded-3xl object-cover" />
      </div>
    )
  }

  const type = resolveOrderType(chosenType, hasTable, !!restaurant?.delivery.enabled)
  const fee = type === 'delivery' && restaurant?.delivery.enabled ? restaurant.delivery.fee : 0
  const discount = bestPromotion(promotions, { subtotal, type })?.discount ?? 0
  const closed = !!restaurant && !restaurant.is_open
  const blocked = !restaurant || hasUnavailable || closed

  return (
    <div>
      <h1 className={pageTitle}>{t('c.cart.title')}</h1>
      <p className="mt-1 flex flex-wrap items-center gap-x-4 text-muted-foreground">
        <span className="font-semibold text-foreground">{name}</span>
        {tableName && <span>{tableName}</span>}
        <Link to={`/r/${slug}`} className="inline-flex min-h-11 items-center underline underline-offset-4">{t('c.cart.backToMenu')}</Link>
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_23rem] lg:items-start lg:gap-6">
      <div>
        {menu.isPending ? <ListSkeleton rows={lines.length} /> : menu.isError ? <ErrorState message={t('c.cart.loadError')} onRetry={() => void menu.refetch()} /> : (
          <ul className="space-y-3">
            {items.map(({ line, product, lineTotal }) => {
              const label = product?.name ?? t('c.cart.unavailable')
              const actions = (
                <>
                  {product && (
                    <div className="w-full">
                      <label htmlFor={`note-${line.productId}`} className="text-sm text-muted-foreground">{t('c.cart.note')}</label>
                      <Input id={`note-${line.productId}`} value={line.notes} maxLength={120} placeholder={t('c.cart.notePlaceholder')} onChange={(e) => setNotes(line.productId, e.target.value)} className="mt-1 h-11 bg-tint" />
                    </div>
                  )}
                  {product && <QtyStepper value={line.quantity} label={label} onChange={(n) => setQuantity(line.productId, n)} />}
                  <Button type="button" variant="ghost" className="h-11 gap-1.5 px-3 text-muted-foreground" aria-label={t('c.cart.removeAria', { name: label })} onClick={() => remove(line.productId)}><Trash2 className="size-4" aria-hidden />{t('c.cart.remove')}</Button>
                </>
              )
              return product ? (
                <DishLine key={line.productId} name={product.name} price={lineTotal} imageUrl={product.image_url}
                  sub={<p className="tnum mt-1 text-sm text-muted-foreground">{line.quantity} × {formatMoney(product.price)}</p>}>{actions}</DishLine>
              ) : (
                <li key={line.productId} className="rounded-2xl bg-card p-4">
                  <p role="alert" className="font-semibold text-destructive line-through decoration-1">{label}</p>
                  <div className="mt-2 flex justify-end">{actions}</div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {menu.data && (
        <section aria-label={t('c.cart.total')} className={cn(panel, 'lg:sticky lg:top-4')}>
          <dl className="space-y-1">
            <div className="flex justify-between"><dt>{t('c.cart.subtotal')}</dt><dd className="tnum">{formatMoney(subtotal)}</dd></div>
            {discount > 0 && <div className="flex justify-between"><dt>{t('c.cart.discount')}</dt><dd className="tnum">−{formatMoney(discount)}</dd></div>}
            {type === 'delivery' && fee > 0 && <div className="flex justify-between"><dt>{t('c.cart.deliveryFee')}</dt><dd className="tnum">{formatMoney(fee)}</dd></div>}
            <div className="flex justify-between border-t pt-3 text-xl font-bold"><dt>{t('c.cart.total')}</dt><dd className="tnum">{formatMoney(subtotal - discount + fee)}</dd></div>
          </dl>
          {type !== 'delivery' && restaurant?.delivery.enabled && <p className="mt-2 text-sm text-muted-foreground">{t('c.cart.feeNote')}</p>}
          {hasUnavailable && <p role="alert" className="mt-3 text-sm text-destructive">{t('c.cart.unavailableBlock')}</p>}
          {closed && restaurant && <p role="status" className="mt-3 text-sm">{t('c.cart.closedBlock')} {opensText(t, nextOpening(restaurant.opening_hours))}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button type="button" disabled={blocked} onClick={() => navigate('/checkout')} className="h-12 flex-1 rounded-full bg-cta px-6 text-base font-semibold text-cta-foreground hover:bg-cta/90">{t('c.cart.checkout')}</Button>
            <Button type="button" variant="ghost" className="h-11" onClick={() => clear()}>{t('c.cart.clear')}</Button>
          </div>
        </section>
      )}
      </div>
    </div>
  )
}
