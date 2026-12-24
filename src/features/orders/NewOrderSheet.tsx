import { Minus, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { QueryError } from '@/components/shared/QueryError'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useMenu } from '@/features/customer/hooks'
import { bestPromotion } from '@/features/promotions/policy'
import { useCategories, useMyRestaurant, useProducts } from '@/features/restaurant/hooks'
import { useT } from '@/hooks/useT'
import { useCreateStaffOrder, useTables } from './hooks'

const PHONE = /^\+998\d{9}$/

export function NewOrderSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, formatMoney } = useT()
  const create = useCreateStaffOrder()
  const tables = useTables(open)
  const cats = useCategories()
  const prods = useProducts()
  const { data: restaurant } = useMyRestaurant()
  const [type, setType] = useState<'dine_in' | 'delivery'>('dine_in')
  const [tableId, setTableId] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('+998')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [search, setSearch] = useState('')
  const [qty, setQty] = useState<Record<string, number>>({})
  const [submitted, setSubmitted] = useState(false)

  const products = useMemo(() => (prods.data ?? []).filter((p) => p.is_available), [prods.data])
  const grouped = useMemo(() => {
    const s = search.trim().toLowerCase()
    return (cats.data ?? []).filter((c) => c.is_active)
      .map((c) => ({ cat: c, items: products.filter((p) => p.category_id === c.id && (!s || p.name.toLowerCase().includes(s))) }))
      .filter((g) => g.items.length)
  }, [cats.data, products, search])
  const lines = products.filter((p) => qty[p.id] > 0)
  const subtotal = lines.reduce((n, p) => n + p.price * qty[p.id], 0)
  const delivery = type === 'delivery' && restaurant?.delivery
  const fee = delivery ? restaurant.delivery.fee : 0
  // Preview only (running promotions via the public menu: staff need no promotions.manage); the server recomputes the real discount.
  const promotions = useMenu(restaurant?.slug).data?.promotions ?? []
  const discount = bestPromotion(promotions, { subtotal, type })?.discount ?? 0
  const deliveryOff = type === 'delivery' && restaurant && !restaurant.delivery.enabled

  const err = {
    table: type === 'dine_in' && !tableId,
    items: lines.length === 0,
    name: type === 'delivery' && name.trim().length < 2,
    phone: type === 'delivery' && !PHONE.test(phone),
    address: type === 'delivery' && address.trim().length < 5,
    min: type === 'delivery' && !!restaurant && subtotal < restaurant.delivery.min_order,
  }
  const invalid = Object.values(err).some(Boolean) || !!deliveryOff
  const set = (id: string, d: number) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(50, (q[id] ?? 0) + d)) }))

  const reset = () => { setQty({}); setNotes(''); setSearch(''); setTableId(''); setName(''); setPhone('+998'); setAddress(''); setSubmitted(false) }
  const submit = async () => {
    setSubmitted(true)
    if (invalid) return
    try {
      await create.mutateAsync({
        type, tableId: type === 'dine_in' ? tableId : null, items: lines.map((p) => ({ productId: p.id, quantity: qty[p.id] })),
        customerName: name, customerPhone: type === 'delivery' || phone.length > 4 ? phone : '', deliveryAddress: address, notes,
      })
      reset()
      onClose()
    } catch { /* toast shown by the mutation */ }
  }
  const tableOptions = (tables.data ?? []).filter((x) => x.is_active && (x.status === 'available' || x.status === 'occupied'))
    .map((x) => ({ value: x.id, label: `${x.name} (${t(`o.tableStatus.${x.status}`)})` }))
  const show = (bad: boolean) => submitted && bad
  // The offending field may be scrolled out of sight, so the reason is repeated next to the submit button.
  const problem = !submitted ? '' : err.table ? t('o.v.tableRequired') : err.items ? t('o.v.itemsRequired') : err.name ? t('o.v.nameRequired')
    : err.phone ? t('o.v.phoneInvalid') : err.address ? t('o.v.addressRequired') : err.min && restaurant ? t('o.v.minOrder', { amount: formatMoney(restaurant.delivery.min_order) }) : ''
  const menuError = cats.error ?? prods.error

  return (
    <Sheet open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <SheetContent className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="border-b pr-14"><SheetTitle>{t('o.orders.newOrder')}</SheetTitle></SheetHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t('o.orders.type')}</Label>
              <FilterSelect label={t('o.orders.type')} className="w-full data-[size=default]:h-11" value={type} onChange={(v) => setType(v as 'dine_in' | 'delivery')}
                options={[{ value: 'dine_in', label: t('o.type.dine_in') }, { value: 'delivery', label: t('o.type.delivery') }]} />
            </div>
            {type === 'dine_in' ? (
              <div className="space-y-1.5">
                <Label>{t('o.orders.table')}</Label>
                <FilterSelect label={t('o.orders.table')} className="w-full data-[size=default]:h-11" value={tableId} onChange={setTableId} options={[{ value: '', label: t('o.orders.pickTable') }, ...tableOptions]} />
                {show(err.table) && <p className="text-sm text-destructive" role="alert">{t('o.v.tableRequired')}</p>}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="no-name">{t('o.orders.customer')}</Label>
                <Input id="no-name" className="h-11" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={show(err.name)} />
                {show(err.name) && <p className="text-sm text-destructive" role="alert">{t('o.v.nameRequired')}</p>}
              </div>
            )}
          </div>
          {type === 'delivery' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="no-phone">{t('o.orders.phone')}</Label>
                <Input id="no-phone" className="h-11" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={show(err.phone)} />
                {show(err.phone) && <p className="text-sm text-destructive" role="alert">{t('o.v.phoneInvalid')}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="no-addr">{t('o.orders.address')}</Label>
                <Input id="no-addr" className="h-11" value={address} onChange={(e) => setAddress(e.target.value)} aria-invalid={show(err.address)} />
                {show(err.address) && <p className="text-sm text-destructive" role="alert">{t('o.v.addressRequired')}</p>}
              </div>
            </div>
          )}
          {deliveryOff && <p className="text-sm text-destructive" role="alert">{t('o.err.delivery_disabled')}</p>}

          <div className="space-y-2">
            <Label htmlFor="no-search">{t('o.orders.addDishes')}</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input id="no-search" className="h-11 pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('r.menu.search')} />
            </div>
            <div className="space-y-3 rounded-lg border p-3">
              {menuError ? <QueryError error={menuError} onRetry={() => { void cats.refetch(); void prods.refetch() }} />
                : cats.isLoading || prods.isLoading ? <div className="space-y-2" aria-busy="true"><Skeleton className="h-11" /><Skeleton className="h-11" /><Skeleton className="h-11" /></div>
                : grouped.length === 0 && <p className="text-sm text-muted-foreground">{t('o.orders.noDishes')}</p>}
              {grouped.map((g) => (
                <div key={g.cat.id}>
                  <h4 className="mb-1 text-xs font-medium text-muted-foreground">{g.cat.name}</h4>
                  <ul className="divide-y">
                    {g.items.map((p) => (
                      <li key={p.id} className="flex items-center gap-2 py-1.5">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium [overflow-wrap:anywhere]">{p.name}</div>
                          <div className="tnum text-xs text-muted-foreground">{formatMoney(p.price)}</div>
                        </div>
                        <Button type="button" size="icon" className="size-11" variant="outline" aria-label={t('o.orders.less', { name: p.name })} disabled={!qty[p.id]} onClick={() => set(p.id, -1)}><Minus /></Button>
                        <span className="tnum w-6 text-center text-sm font-semibold" aria-live="polite">{qty[p.id] ?? 0}</span>
                        <Button type="button" size="icon" className="size-11" variant="outline" aria-label={t('o.orders.more', { name: p.name })} onClick={() => set(p.id, 1)}><Plus /></Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {show(err.items) && <p className="text-sm text-destructive" role="alert">{t('o.v.itemsRequired')}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="no-notes">{t('o.orders.notes')}</Label>
            <Textarea id="no-notes" rows={2} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <SheetFooter className="border-t">
          <dl className="tnum space-y-0.5 text-sm">
            {discount > 0 && <div className="flex justify-between gap-2 text-muted-foreground"><dt>{t('o.orders.discount')}</dt><dd>−{formatMoney(discount)}</dd></div>}
            {fee > 0 && <div className="flex justify-between gap-2 text-muted-foreground"><dt>{t('o.orders.deliveryFee')}</dt><dd>{formatMoney(fee)}</dd></div>}
            <div className="flex justify-between gap-2 text-lg font-semibold"><dt>{t('o.orders.total')}</dt><dd>{formatMoney(subtotal - discount + fee)}</dd></div>
          </dl>
          {problem && <p className="text-sm text-destructive" role="alert">{problem}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="h-12" onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="button" className="h-12 flex-1 text-base font-semibold" disabled={create.isPending} onClick={submit}>{t('o.orders.submit')}</Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
