import { Plus, Search, TriangleAlert, UtensilsCrossed } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { AboutBlock } from '@/features/customer/AboutBlock'
import { DishCard } from '@/features/customer/DishCard'
import { useAddToCart, useDocTitle, useMenu, useResolvedTable } from '@/features/customer/hooks'
import { nextOpening } from '@/features/customer/hours'
import { opensText } from '@/features/customer/messages'
import { MenuNav, sectionId } from '@/features/customer/MenuNav'
import { QtyStepper } from '@/features/customer/QtyStepper'
import { RestaurantHeader } from '@/features/customer/RestaurantHeader'
import { themeStyle } from '@/features/customer/theme'
import { useT } from '@/hooks/useT'
import { RuleError } from '@/services/errors'
import { useCartStore } from '@/stores/cart'

function NotFound() {
  const { t } = useT()
  useDocTitle(t('c.rest.notFoundTitle'))
  return (
    <div className="py-16">
      <h1 className="text-3xl tracking-tight">{t('c.rest.notFoundTitle')}</h1>
      <p className="mt-2 max-w-md text-muted-foreground">{t('c.rest.notFoundText')}</p>
      <Link to="/restaurants" className={`${buttonVariants()} mt-6 h-11 px-5 text-base`}>{t('c.nav.restaurants')}</Link>
    </div>
  )
}

function MenuSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="h-10 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-1/3" />
      <div className="space-y-4 pt-6">{Array.from({ length: 5 }, (_, i) => <div key={i} className="space-y-2 border-b pb-4"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-1/2" /></div>)}</div>
    </div>
  )
}

export default function RestaurantPublicPage() {
  const { t, formatMoney } = useT()
  const { restaurantSlug = '' } = useParams()
  const [sp] = useSearchParams()
  const tableParam = sp.get('table')
  const menu = useMenu(restaurantSlug)
  const table = useResolvedTable(restaurantSlug, tableParam)
  const [search, setSearch] = useState('')
  const r = menu.data?.restaurant
  useDocTitle(r?.name ?? '')

  const cartSlug = useCartStore((s) => s.slug)
  const lines = useCartStore((s) => s.lines)
  const setQuantity = useCartStore((s) => s.setQuantity)
  const setTable = useCartStore((s) => s.setTable)
  const clearTable = useCartStore((s) => s.clearTable)
  const add = useAddToCart(restaurantSlug, r?.name ?? '')

  useEffect(() => {
    if (r && table.data) setTable(r.slug, r.name, table.data.id, table.data.name)
  }, [r, table.data, setTable])
  useEffect(() => {
    if (tableParam && table.isError && cartSlug === restaurantSlug) clearTable()
  }, [tableParam, table.isError, cartSlug, restaurantSlug, clearTable])

  const sections = useMemo(() => {
    if (!menu.data) return []
    const q = search.trim().toLowerCase()
    return menu.data.categories
      .map((c) => ({ ...c, products: menu.data.products.filter((p) => p.category_id === c.id && (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))) }))
      .filter((c) => c.products.length > 0)
  }, [menu.data, search])

  if (menu.isPending) return <MenuSkeleton />
  if (menu.isError) {
    if (menu.error instanceof RuleError && menu.error.code === 'restaurant_not_found') return <NotFound />
    return <ErrorState message={t('c.rest.loadError')} onRetry={() => void menu.refetch()} />
  }

  const data = menu.data
  const rest = data.restaurant
  const qtyOf = (id: string) => (cartSlug === rest.slug ? lines.find((l) => l.productId === id)?.quantity ?? 0 : 0)
  const canOrder = rest.is_open
  const tableInvalid = !!tableParam && table.isError
  const hasMenu = data.products.length > 0

  return (
    <div style={themeStyle(rest.primary_color, rest.secondary_color)} className="-mx-4 min-h-[60vh] bg-background px-4 pb-10 pt-4 text-foreground sm:mx-0 sm:rounded-3xl sm:px-8 sm:pt-6 sm:ring-1 sm:ring-border">
      <RestaurantHeader r={rest} />

      {tableParam && table.data && (
        <div role="status" className="mt-5 rounded-2xl bg-primary px-5 py-3.5 text-primary-foreground">
          <p className="font-semibold">{t('c.rest.table', { name: table.data.name })}</p>
          <p className="text-sm">{t('c.rest.tableHint')}</p>
        </div>
      )}
      {tableInvalid && (
        <div role="alert" className="mt-5 flex items-start gap-3 rounded-2xl border border-destructive/40 bg-card px-4 py-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />{t('c.rest.tableInvalid')}
        </div>
      )}
      {!canOrder && (
        <div role="status" className="mt-5 flex items-start gap-3 rounded-2xl border border-primary/50 bg-tint-warm px-4 py-3 text-sm">
          <UtensilsCrossed className="mt-0.5 size-4 shrink-0" aria-hidden />{t('c.rest.closedNotice', { opens: opensText(t, nextOpening(rest.opening_hours)) })}
        </div>
      )}

      {data.promotions.length > 0 && (
        <section aria-label={t('c.promo.title')} className="ikat-weave mt-6 rounded-2xl px-5 py-5">
          <h2 className="text-2xl">{t('c.promo.title')}</h2>
          <ul className="mt-2 space-y-2">
            {data.promotions.map((p) => (
              <li key={p.id}>
                <span className="tnum mr-1 inline-block rounded-full bg-primary px-2.5 font-bold text-primary-foreground">−{p.discount_percent}%</span> <span className="font-semibold">{p.title}</span>
                <span className="text-sm text-foreground/80">
                  {p.min_order > 0 && ` · ${t('c.promo.from', { amount: formatMoney(p.min_order) })}`}
                  {p.order_type !== 'all' && ` · ${t(p.order_type === 'delivery' ? 'c.promo.deliveryOnly' : 'c.promo.dineInOnly')}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The sticky section bar lives only as long as the menu. */}
      <div>
      <h2 className="mt-12 text-4xl tracking-tight">{t('c.rest.menu')}</h2>
      {!hasMenu ? <p className="py-8 text-muted-foreground">{t('c.rest.emptyMenu')}</p> : (
        <>
          <div className="relative mt-4 mb-3 max-w-xl">
            <label htmlFor="dish-search" className="sr-only">{t('c.rest.searchDish')}</label>
            <Search className="pointer-events-none absolute left-4 top-4 size-4 text-muted-foreground" aria-hidden />
            <Input id="dish-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('c.rest.searchDish')} autoComplete="off" className="h-12 rounded-full bg-card pl-10" />
          </div>
          <MenuNav items={sections.map((s) => ({ id: s.id, name: s.name, image: s.products.find((p) => p.image_url)?.image_url }))} />
          {sections.length === 0 && <p className="py-8 text-muted-foreground" role="status">{t('c.rest.noDishes')}</p>}
          {sections.map((s) => (
            <section key={s.id} id={sectionId(s.id)} aria-labelledby={`h-${s.id}`} className="scroll-mt-20 pt-10">
              <h3 id={`h-${s.id}`} className="font-display mb-4 text-3xl tracking-tight text-(--brand-ink)">{s.name}</h3>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {s.products.map((p, pi) => {
                  const q = qtyOf(p.id)
                  return (
                    <DishCard key={p.id} index={pi} name={p.name} description={p.description} price={p.price} imageUrl={p.image_url}>
                      {q > 0
                        ? <QtyStepper value={q} label={p.name} onChange={(n) => (n > q ? add(p.id) : setQuantity(p.id, n))} />
                        : <Button type="button" disabled={!canOrder} aria-label={t('c.rest.addAria', { name: p.name })} onClick={() => add(p.id)} className="h-11 gap-1.5 rounded-full px-5 text-base font-semibold"><Plus className="size-4" aria-hidden />{t('c.rest.add')}</Button>}
                    </DishCard>
                  )
                })}
              </ul>
            </section>
          ))}
        </>
      )}
      </div>

      <AboutBlock r={rest} />
    </div>
  )
}
