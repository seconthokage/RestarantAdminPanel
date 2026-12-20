import { ArrowDown, ArrowUp, Pencil, Plus, SearchX, Tags, Trash2, UtensilsCrossed } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { ErrorState } from '@/components/shared/ErrorState'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { EmptyState } from '@/components/shared/EmptyState'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { Gate } from '@/components/shared/Gate'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { useCategories, useDeleteProduct, useProducts, useRestaurantPerms, useUpdateProduct } from '@/features/restaurant/hooks'
import { ProductSheet } from '@/features/restaurant/ProductSheet'
import type { Product } from '@/types/db'

const DEFAULTS = { q: '', cat: 'all', status: 'all', sort: 'name', dir: 'asc' }

export default function MenuPage() {
  const { t, formatMoney } = useT()
  const { can } = useRestaurantPerms()
  const manage = can('menu.manage')
  const { values, set, clear, resetKey, isFiltered } = useListParams(DEFAULTS)
  const products = useProducts()
  const cats = useCategories()
  const toggle = useUpdateProduct(true)
  const del = useDeleteProduct()
  const [sheet, setSheet] = useState<{ product: Product | null } | null>(null)
  const [confirm, setConfirm] = useState<Product | null>(null)

  const catName = useMemo(() => new Map((cats.data ?? []).map((c) => [c.id, c.name])), [cats.data])
  const rows = useMemo(() => {
    const s = values.q.trim().toLowerCase()
    const k = values.dir === 'asc' ? 1 : -1
    return (products.data ?? [])
      .filter((p) => (!s || p.name.toLowerCase().includes(s)) && (values.cat === 'all' || p.category_id === values.cat)
        && (values.status === 'all' || (values.status === 'available') === p.is_available))
      .sort((a, b) => k * (values.sort === 'price' ? a.price - b.price : a.name.localeCompare(b.name)))
  }, [products.data, values])

  const head = (
    <PageHeader title={t('rnav.menu')} actions={
      <Gate allowed={manage}><Button disabled={!cats.data?.length} onClick={() => setSheet({ product: null })}><Plus /> {t('r.menu.add')}</Button></Gate>
    } />
  )
  const error = products.error ?? cats.error
  if (error) return <>{head}<QueryError error={error} onRetry={() => { products.refetch(); cats.refetch() }} /></>
  if (cats.data && cats.data.length === 0) {
    return (
      <>{head}
        <EmptyState icon={Tags} title={t('r.menu.noCategoriesTitle')} description={t('r.menu.noCategoriesText')}
          action={<Link to="/dashboard/categories" className={buttonVariants()}>{t('r.menu.goCategories')}</Link>} />
      </>
    )
  }

  const loading = products.isLoading || cats.isLoading
  const dirUp = values.dir === 'asc'
  const SortIcon = dirUp ? ArrowUp : ArrowDown

  return (
    <>
      {head}
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('r.menu.search')}>
        <FilterSelect label={t('r.menu.colCategory')} value={values.cat} onChange={(cat) => set({ cat })}
          options={[{ value: 'all', label: t('r.menu.allCategories') }, ...(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
        <FilterSelect label={t('r.menu.colStatus')} value={values.status} onChange={(status) => set({ status })}
          options={[{ value: 'all', label: t('r.menu.allStatuses') }, { value: 'available', label: t('r.menu.available') }, { value: 'unavailable', label: t('r.menu.unavailable') }]} />
        <div className="flex items-center gap-1.5">
          <FilterSelect label={t('sa.table.sortBy')} value={values.sort} onChange={(sort) => set({ sort })} className="w-full sm:w-36"
            options={[{ value: 'name', label: t('r.menu.colName') }, { value: 'price', label: t('r.menu.colPrice') }]} />
          <Button variant="outline" size="icon" aria-label={t('sa.table.toggleDirection')} onClick={() => set({ dir: dirUp ? 'desc' : 'asc' })}><SortIcon /></Button>
        </div>
      </DataTableToolbar>

      {products.isError ? <ErrorState onRetry={() => products.refetch()} /> : loading ? (
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4" aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => <li key={i}><Skeleton className="aspect-[4/5] w-full rounded-xl" /></li>)}
        </ul>
      ) : rows.length === 0 ? (
        isFiltered
          ? <EmptyState icon={SearchX} title={t('sa.table.noResults')} description={t('sa.table.noResultsHint')} action={<Button variant="outline" onClick={() => clear()}>{t('sa.table.clearFilters')}</Button>} />
          : <EmptyState title={t('r.menu.emptyTitle')} description={t('r.menu.emptyText')} action={manage ? <Button onClick={() => setSheet({ product: null })}><Plus /> {t('r.menu.add')}</Button> : undefined} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map((p, i) => (
            <li key={p.id} className="rise" style={{ '--i': i } as React.CSSProperties}>
              <Card className={cn('h-full gap-0 py-0 transition-[transform] duration-200 hover:-translate-y-0.5', !p.is_available && 'bg-sunken')}>
                <div className="relative">
                  {p.image_url
                    ? <img src={p.image_url} alt="" loading="lazy" className={cn('aspect-[4/3] w-full object-cover', !p.is_available && 'opacity-50 grayscale')} />
                    : <div aria-hidden className="flex h-14 w-full items-center bg-sunken px-3.5 text-muted-foreground"><UtensilsCrossed className="size-5" /></div>}
                  {p.is_popular && <Badge className="absolute left-2 top-2 bg-accent text-accent-foreground">{t('r.menu.popular')}</Badge>}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-3.5">
                  <h2 className="truncate text-title" title={p.name}>{p.name}</h2>
                  <p className="truncate text-caption text-muted-foreground">{catName.get(p.category_id) ?? '—'}</p>
                  <p className="tnum mt-1 text-lg font-bold">{formatMoney(p.price)}</p>
                </div>
                <div className="flex items-center justify-between gap-2 border-t px-3.5 py-2">
                  <label className="flex items-center gap-2 text-label">
                    <Switch checked={p.is_available} disabled={!manage || toggle.isPending} aria-label={t('r.menu.toggle', { name: p.name })}
                      onCheckedChange={(v) => toggle.mutate({ id: p.id, patch: { is_available: v } })} />
                    <span className={p.is_available ? '' : 'text-muted-foreground'}>{p.is_available ? t('r.menu.available') : t('r.menu.unavailable')}</span>
                  </label>
                  <div className="flex items-center">
                    <Button variant="ghost" size="icon" disabled={!manage} aria-label={`${p.name}: ${t('r.edit')}`} onClick={() => setSheet({ product: p })}><Pencil /></Button>
                    <Button variant="ghost" size="icon" disabled={!manage} aria-label={`${p.name}: ${t('r.delete')}`} onClick={() => setConfirm(p)}><Trash2 /></Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <ProductSheet open={!!sheet} product={sheet?.product ?? null} categories={cats.data ?? []} onClose={() => setSheet(null)} />
      <ConfirmDialog
        open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null) }} destructive
        title={t('r.menu.deleteTitle', { name: confirm?.name ?? '' })} description={t('r.menu.deleteText')} confirmLabel={t('r.delete')}
        onConfirm={() => del.mutateAsync(confirm!.id)}
      />
    </>
  )
}
