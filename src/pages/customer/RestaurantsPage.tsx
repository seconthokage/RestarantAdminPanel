import { Check, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ErrorState } from '@/components/shared/ErrorState'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CardGridSkeleton } from '@/features/customer/Bits'
import { useDocTitle, useRestaurantList } from '@/features/customer/hooks'
import { RestaurantEntry } from '@/features/customer/RestaurantEntry'
import { useDebounce } from '@/hooks/useDebounce'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'

const DEFAULTS = { q: '', category: '', open: '', sort: 'popular' }
const select = 'h-11 w-full rounded-full border border-input bg-tint px-4 text-base'

export default function RestaurantsPage() {
  const { t } = useT()
  useDocTitle(t('c.list.title'))
  const { values, set, clear, isFiltered } = useListParams(DEFAULTS)
  const [text, setText] = useState(values.q)
  const debounced = useDebounce(text, 300)
  useEffect(() => { set({ q: debounced.trim() }) }, [debounced, set])
  useEffect(() => { setText((cur) => (cur.trim() === values.q ? cur : values.q)) }, [values.q])

  const sort = values.sort === 'name' ? 'name' : 'popular'
  const list = useRestaurantList({ search: values.q, category: values.category, openNow: values.open === '1', sort })
  const all = useRestaurantList({})
  const categories = useMemo(() => [...new Set((all.data ?? []).map((r) => r.category))].sort((a, b) => a.localeCompare(b)), [all.data])
  const openOnly = values.open === '1'

  return (
    <div>
      <h1 className="text-4xl tracking-tight sm:text-6xl">{t('c.list.title')}</h1>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="mt-6 grid gap-3 rounded-3xl bg-card p-3 sm:grid-cols-[1fr_12rem_12rem] sm:p-4">
        <div className="relative">
          <label htmlFor="rl-q" className="sr-only">{t('c.list.search')}</label>
          <Search className="pointer-events-none absolute left-4 top-3.5 size-4 text-muted-foreground" aria-hidden />
          <Input id="rl-q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('c.list.search')} autoComplete="off" className="h-11 rounded-full bg-tint pl-10" />
        </div>
        <div>
          <label htmlFor="rl-cat" className="sr-only">{t('c.list.category')}</label>
          <select id="rl-cat" className={select} value={values.category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">{t('c.list.allCategories')}</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="rl-sort" className="sr-only">{t('c.list.sort')}</label>
          <select id="rl-sort" className={select} value={sort} onChange={(e) => set({ sort: e.target.value })}>
            <option value="popular">{t('c.list.sortPopular')}</option>
            <option value="name">{t('c.list.sortName')}</option>
          </select>
        </div>
        <button type="button" aria-pressed={openOnly} onClick={() => set({ open: openOnly ? '' : '1' })}
          className={cn('flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium sm:col-span-3 sm:w-fit', openOnly ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-tint')}>
          <span aria-hidden className={cn('flex size-4 items-center justify-center rounded-sm border', openOnly ? 'border-current' : 'border-foreground/50')}>{openOnly && <Check className="size-3" />}</span>{t('c.list.openOnly')}
        </button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground" aria-live="polite">{list.data ? t('c.list.found', { n: list.data.length }) : '\u00a0'}</p>
      <div className="mt-3">
        {list.isPending ? <CardGridSkeleton n={6} /> : list.isError ? <ErrorState onRetry={() => void list.refetch()} /> : list.data.length === 0 ? (
          <div className="rounded-3xl bg-tint px-6 py-14 text-center">
            <h2 className="text-2xl">{t('c.list.empty')}</h2>
            <p className="mt-1 text-muted-foreground">{t('c.list.emptyHint')}</p>
            {isFiltered && <Button variant="outline" className="mt-5 h-11 rounded-full px-5" onClick={() => { clear(); setText('') }}>{t('c.list.reset')}</Button>}
          </div>
        ) : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.data.map((r, i) => <RestaurantEntry key={r.slug} r={r} index={i} />)}</ul>}
      </div>
    </div>
  )
}
