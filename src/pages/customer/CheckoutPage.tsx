import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { QrCode } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ListSkeleton, pageTitle, panel } from '@/features/customer/Bits'
import { Choice } from '@/features/customer/Choice'
import { useCartPricing, useDocTitle } from '@/features/customer/hooks'
import { bestPromotion } from '@/features/promotions/policy'
import { orderErrorMessage } from '@/features/customer/messages'
import { formatPhone, normalizePhone } from '@/features/customer/phone'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { publicApi } from '@/services'
import { RuleError } from '@/services/errors'
import { resolveOrderType, useCartStore } from '@/stores/cart'
import { useGuestStore } from '@/stores/guest'
import { useMyOrders } from '@/stores/my-orders'

interface FormValues { type: 'dine_in' | 'delivery'; name: string; phone: string; address: string; instructions: string; notes: string; remember: boolean }

function Field({ id, label, optional, error, children }: { id: string; label: string; optional?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}{optional && <span className="font-normal text-muted-foreground"> ({optional})</span>}</Label>
      {children}
      {error && <p id={`${id}-err`} role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

export default function CheckoutPage() {
  const { t } = useT()
  useDocTitle(t('c.checkout.title'))
  const { slug, lines, menu, restaurant, items, subtotal, hasUnavailable, promotions } = useCartPricing()

  if (!slug || lines.length === 0) {
    return (
      <div className="py-12">
        <h1 className={pageTitle}>{t('c.cart.empty')}</h1>
        <Link to="/restaurants" className={cn(buttonVariants(), 'mt-6 h-11 px-5 text-base')}>{t('c.cart.toRestaurants')}</Link>
      </div>
    )
  }
  if (menu.isPending) return <ListSkeleton rows={4} />
  if (menu.isError || !restaurant) return <ErrorState message={t('c.cart.loadError')} onRetry={() => void menu.refetch()} />
  return <CheckoutForm slug={slug} restaurant={restaurant} items={items} subtotal={subtotal} hasUnavailable={hasUnavailable} promotions={promotions} />
}

type Pricing = ReturnType<typeof useCartPricing>
function CheckoutForm({ slug, restaurant, items, subtotal, hasUnavailable, promotions }: { slug: string; restaurant: NonNullable<Pricing['restaurant']>; items: Pricing['items']; subtotal: number; hasUnavailable: boolean; promotions: Pricing['promotions'] }) {
  const { t, formatMoney, formatNumber } = useT()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const guest = useGuestStore.getState()
  const tableId = useCartStore((s) => s.tableId)
  const tableName = useCartStore((s) => s.tableName)
  const savedType = useCartStore((s) => s.type)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const busy = useRef(false)

  const canDineIn = !!tableId
  const canDeliver = restaurant.delivery.enabled
  const initialType: FormValues['type'] = resolveOrderType(savedType, canDineIn, canDeliver)

  const schema = useMemo(() => z.object({
    type: z.enum(['dine_in', 'delivery']), name: z.string().max(60), phone: z.string().max(20), address: z.string().max(200),
    instructions: z.string().max(200), notes: z.string().max(300), remember: z.boolean(),
  }).superRefine((v, ctx) => {
    if (v.type !== 'delivery') return
    if (v.name.trim().length < 2) ctx.addIssue({ code: 'custom', path: ['name'], message: t('c.checkout.v.name') })
    if (!normalizePhone(v.phone)) ctx.addIssue({ code: 'custom', path: ['phone'], message: t('c.checkout.v.phone') })
    if (v.address.trim().length < 5) ctx.addIssue({ code: 'custom', path: ['address'], message: t('c.checkout.v.address') })
  }), [t])

  const { register, handleSubmit, watch, setValue, formState: { errors, isSubmitting, isSubmitted } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { type: initialType, name: guest.name, phone: formatPhone(guest.phone), address: guest.address, instructions: '', notes: '', remember: true },
  })
  const type = watch('type')
  const phone = watch('phone')
  const delivery = type === 'delivery'
  const fee = delivery ? restaurant.delivery.fee : 0
  const discount = bestPromotion(promotions, { subtotal, type: delivery ? 'delivery' : 'dine_in' })?.discount ?? 0
  const missing = delivery ? Math.max(0, restaurant.delivery.min_order - subtotal) : 0
  const closed = !restaurant.is_open
  const noWay = !canDineIn && !canDeliver
  const blocked = hasUnavailable || closed || missing > 0 || noWay
  const reason = hasUnavailable ? t('c.cart.unavailableBlock') : closed ? t('c.cart.closedBlock') : missing > 0 ? t('c.checkout.belowMin', { amount: formatNumber(missing) }) : null

  const onSubmit = handleSubmit(async (v) => {
    if (busy.current || blocked) return
    busy.current = true
    setSubmitError(null)
    const cart = useCartStore.getState()
    try {
      const res = await publicApi.createOrder({
        slug, type: v.type, tableId: v.type === 'dine_in' ? tableId : null,
        items: cart.lines.map((l) => ({ productId: l.productId, quantity: l.quantity, notes: l.notes || undefined })),
        customer: v.type === 'delivery' ? { name: v.name.trim(), phone: normalizePhone(v.phone) ?? '', address: v.address.trim(), instructions: v.instructions.trim() } : {},
        notes: v.notes.trim() || undefined,
      })
      useMyOrders.getState().add({ orderId: res.orderId, token: res.trackingToken, slug, number: res.number, createdAt: new Date().toISOString() })
      if (v.type === 'delivery' && v.remember) useGuestStore.getState().save({ name: v.name.trim(), phone: formatPhone(v.phone), address: v.address.trim() })
      navigate(`/order/${res.orderId}`, { replace: true })
      cart.clear()
    } catch (e) {
      busy.current = false
      setSubmitError(orderErrorMessage(t, e))
      if (e instanceof RuleError) {
        if (['product_unavailable', 'product_invalid', 'restaurant_closed', 'below_min_order', 'delivery_disabled'].includes(e.code)) void qc.invalidateQueries({ queryKey: ['public', 'menu', slug] })
        if (e.code === 'table_invalid') { cart.clearTable(); if (canDeliver) setValue('type', 'delivery') }
      }
    }
  })

  const err = (k: keyof FormValues) => (errors[k]?.message as string | undefined)
  const invalid = (k: keyof FormValues) => ({ 'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `${k}-err` : undefined })
  const typeReg = register('type', { onChange: (e) => useCartStore.getState().setType(e.target.value as FormValues['type']) })

  return (
    <div>
      <h1 className={pageTitle}>{t('c.checkout.title')}</h1>
      <p className="mt-1 text-muted-foreground"><span className="font-semibold text-foreground">{restaurant.name}</span> · <Link to="/cart" className="inline-flex min-h-11 items-center underline underline-offset-4">{t('c.checkout.editCart')}</Link></p>

      <form onSubmit={onSubmit} noValidate className="mt-4 grid gap-6 lg:grid-cols-[1fr_23rem] lg:items-start">
        <div className={cn(panel, 'space-y-6')}>
        <fieldset className="space-y-2">
          <legend className="mb-2 font-semibold">{t('c.checkout.type')}</legend>
          <div className="grid grid-cols-2 gap-2">
            <Choice value="dine_in" disabled={!canDineIn} {...typeReg}>{t('c.checkout.dineIn')}{tableName ? ` · ${tableName}` : ''}</Choice>
            {canDeliver && <Choice value="delivery" {...typeReg}>{t('c.checkout.delivery')}</Choice>}
          </div>
          {!canDineIn && (
            <div className="flex items-start gap-3 rounded-2xl bg-tint-warm p-3 text-sm">
              <QrCode className="mt-0.5 size-5 shrink-0" aria-hidden />
              <div><p className="font-semibold">{t('c.checkout.needQr')}</p><p className="text-muted-foreground">{canDeliver ? t('c.checkout.needQrText') : t('c.checkout.onlyQr')}</p></div>
            </div>
          )}
        </fieldset>

        {delivery && (
          <div className="space-y-4">
            <Field id="name" label={t('c.checkout.name')} error={err('name')}><Input id="name" autoComplete="name" className="h-11 bg-tint" {...invalid('name')} {...register('name')} /></Field>
            <Field id="phone" label={t('c.checkout.phone')} error={err('phone')}>
              <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" className="h-11 bg-tint" {...invalid('phone')} {...register('phone', { onChange: (e) => setValue('phone', formatPhone(e.target.value), { shouldValidate: isSubmitted }) })} value={phone} />
            </Field>
            <Field id="address" label={t('c.checkout.address')} error={err('address')}><Input id="address" autoComplete="street-address" className="h-11 bg-tint" {...invalid('address')} {...register('address')} /></Field>
            <Field id="instructions" label={t('c.checkout.instructions')} optional={t('c.checkout.optional')}><Textarea id="instructions" rows={2} className="bg-tint" {...register('instructions')} /></Field>
            <p className="tnum text-sm text-muted-foreground">
              {t('c.checkout.minOrder', { amount: formatMoney(restaurant.delivery.min_order) })} · {t('c.checkout.fee', { amount: formatMoney(restaurant.delivery.fee) })}
              {restaurant.delivery.eta_minutes > 0 && ` · ${t('c.checkout.eta', { n: restaurant.delivery.eta_minutes })}`}
            </p>
          </div>
        )}
        <Field id="notes" label={t('c.checkout.notes')} optional={t('c.checkout.optional')}><Textarea id="notes" rows={2} className="bg-tint" {...register('notes')} /></Field>
        {delivery && <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-primary" {...register('remember')} />{t('c.checkout.remember')}</label>}

        </div>

        <div className="space-y-4 lg:sticky lg:top-4">
        <section aria-label={t('c.checkout.summary')} className={panel}>
          <h2 className="text-2xl">{t('c.checkout.summary')}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {items.map(({ line, product, lineTotal }) => (
              <li key={line.productId} className="flex items-baseline gap-2"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{line.quantity} × {product?.name ?? t('c.cart.unavailable')}</span><span className="tnum">{formatMoney(lineTotal)}</span></li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1">
            <div className="flex justify-between text-sm"><dt>{t('c.cart.subtotal')}</dt><dd className="tnum">{formatMoney(subtotal)}</dd></div>
            {discount > 0 && <div className="flex justify-between text-sm"><dt>{t('c.cart.discount')}</dt><dd className="tnum">−{formatMoney(discount)}</dd></div>}
            {fee > 0 && <div className="flex justify-between text-sm"><dt>{t('c.cart.deliveryFee')}</dt><dd className="tnum">{formatMoney(fee)}</dd></div>}
            <div className="flex justify-between border-t pt-3 text-xl font-bold"><dt>{t('c.cart.total')}</dt><dd className="tnum">{formatMoney(subtotal - discount + fee)}</dd></div>
          </dl>
          <p className="mt-3 text-sm text-muted-foreground">{t('c.checkout.payment')}</p>
        </section>

        {submitError && <p role="alert" className="rounded-2xl border border-destructive/40 bg-card p-3 text-sm text-destructive">{submitError}</p>}
        {reason && <p role="status" id="checkout-reason" className="text-sm">{reason}</p>}
        <Button type="submit" disabled={isSubmitting || blocked} aria-describedby={reason ? 'checkout-reason' : undefined} className="h-12 w-full rounded-full bg-cta px-6 text-base font-semibold text-cta-foreground hover:bg-cta/90">
          {isSubmitting ? t('c.checkout.submitting') : t('c.checkout.submit')}
        </Button>
        </div>
      </form>
    </div>
  )
}
