import { ArrowRight, Search } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorState } from '@/components/shared/ErrorState'
import { usePublicBranding } from '@/features/branding/hooks'
import { CardGridSkeleton, Section, TextLink, chip } from '@/features/customer/Bits'
import { DishCard } from '@/features/customer/DishCard'
import { useDocTitle, useHome, useRestaurantList } from '@/features/customer/hooks'
import { RestaurantEntry } from '@/features/customer/RestaurantEntry'
import { useT } from '@/hooks/useT'

export default function HomePage() {
  const { t } = useT()
  const { slogan } = usePublicBranding()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  useDocTitle(t('c.home.title'))
  const open = useRestaurantList({ openNow: true, sort: 'popular' })
  const all = useRestaurantList({ sort: 'popular' })
  const home = useHome()
  const openSlugs = new Set((open.data ?? []).slice(0, 6).map((r) => r.slug))
  const morePopular = (home.data?.featured ?? []).filter((r) => !openSlugs.has(r.slug))
  const categories = useMemo(() => [...new Set((all.data ?? []).map((r) => r.category))].sort((a, b) => a.localeCompare(b)), [all.data])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const v = q.trim()
    navigate(v ? `/restaurants?q=${encodeURIComponent(v)}` : '/restaurants')
  }

  return (
    <div>
      <section aria-labelledby="home-h1" className="relative overflow-hidden rounded-[2rem] bg-[radial-gradient(80%_90%_at_85%_40%,var(--tint),transparent_70%),linear-gradient(180deg,color-mix(in_srgb,var(--tint)_55%,var(--background)),var(--background))] px-5 pb-8 pt-10 sm:px-10 lg:grid lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-6 lg:px-14 lg:py-14">
        <div className="relative z-10">
          <h1 id="home-h1" className="max-w-xl text-[2.6rem] leading-[1.05] tracking-tight text-primary sm:text-6xl lg:text-7xl">{slogan}</h1>
          <p className="mt-5 max-w-md text-base text-foreground/75 sm:text-lg">{t('d.home.heroText')}</p>
          <form onSubmit={submit} role="search" className="mt-7 flex max-w-lg items-center gap-1.5 rounded-full bg-card p-1.5 shadow-[0_8px_30px_-14px_rgba(38,60,45,0.35)] ring-1 ring-foreground/8 focus-within:ring-2 focus-within:ring-primary">
            <label htmlFor="home-search" className="sr-only">{t('c.home.searchLabel')}</label>
            <Search className="ml-3 size-5 shrink-0 text-muted-foreground" aria-hidden />
            <input id="home-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('c.home.searchPlaceholder')} autoComplete="off"
              className="h-11 min-w-0 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground" />
            <button type="submit" aria-label={t('c.home.searchButton')} className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-cta px-5 text-base font-semibold text-cta-foreground transition-[transform,filter] duration-150 hover:brightness-105 active:scale-[0.97]">
              <span className="hidden sm:inline">{t('c.home.searchButton')}</span><ArrowRight className="size-5 sm:size-4" aria-hidden />
            </button>
          </form>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1">
            <TextLink to="/restaurants">{t('d.home.browse')}</TextLink>
            {open.data && open.data.length > 0 && <span className="inline-flex items-center gap-2 text-sm text-foreground/75"><span className="live-dot" aria-hidden />{t('d.home.openCount', { n: open.data.length })}</span>}
          </div>
        </div>
        <div className="relative mt-8 flex justify-center lg:mt-0">
          <img src="/food/hero-osh.webp" alt="" width={1000} height={878} fetchPriority="high" decoding="async"
            className="relative z-10 w-full max-w-[34rem] [filter:drop-shadow(0_28px_30px_rgba(38,60,45,0.28))]" />
          <img src="/food/salat-kosa.webp" alt="" width={640} height={576} loading="lazy" aria-hidden
            className="absolute -bottom-4 right-0 z-20 hidden w-28 [filter:drop-shadow(0_14px_16px_rgba(38,60,45,0.28))] sm:block lg:-right-2 lg:w-36" />
        </div>
      </section>

      <Section title={t('c.home.openNow')} action={<TextLink to="/restaurants?open=1">{t('c.home.all')}</TextLink>}>
        {open.isPending ? <CardGridSkeleton /> : open.isError ? <ErrorState message={t('c.home.loadError')} onRetry={() => void open.refetch()} /> : open.data.length === 0
          ? <p className="rounded-2xl bg-tint-warm px-5 py-6 text-foreground/80">{t('c.home.openNowEmpty')}</p>
          : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{open.data.slice(0, 6).map((r, i) => <RestaurantEntry key={r.slug} r={r} index={i} compact />)}</ul>}
      </Section>

      {categories.length > 0 && (
        <Section title={t('c.home.categories')} className="mt-12">
          <ul className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <li key={c}><Link to={`/restaurants?category=${encodeURIComponent(c)}`} className={`${chip} min-h-11 px-5 text-base transition-colors hover:bg-primary hover:text-primary-foreground`}>{c}</Link></li>
            ))}
          </ul>
        </Section>
      )}

      {(home.isPending || home.isError || morePopular.length > 0) && (
        <Section title={t('c.home.popularRestaurants')} action={<TextLink to="/restaurants">{t('c.home.all')}</TextLink>}>
          {home.isPending ? <CardGridSkeleton /> : home.isError ? <ErrorState message={t('c.home.loadError')} onRetry={() => void home.refetch()} /> : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{morePopular.map((r, i) => <RestaurantEntry key={r.slug} r={r} index={i} />)}</ul>
          )}
        </Section>
      )}

      <Section title={t('c.home.popularDishes')}>
        {home.isPending ? <CardGridSkeleton /> : home.isError ? null : (
          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {home.data.popularDishes.map((d, i) => (
              <DishCard key={d.id} index={i} name={d.name} description={d.description} price={d.price} imageUrl={d.image_url}
                sub={<Link to={`/r/${d.restaurant_slug}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4 sm:min-h-0">{d.restaurant_name}</Link>} />
            ))}
          </ul>
        )}
      </Section>

      <section aria-labelledby="how-h" className="mt-16 grid items-center gap-8 overflow-hidden rounded-[2rem] bg-tint px-5 py-8 sm:px-10 sm:py-10 lg:mt-20 lg:grid-cols-2 lg:gap-12">
        <div>
          <h2 id="how-h" className="text-3xl tracking-tight sm:text-4xl">{t('c.home.howTitle')}</h2>
          <ol className="mt-6 space-y-5">
            {(['how1', 'how2', 'how3'] as const).map((k, i) => (
              <li key={k} className="flex gap-4">
                <span aria-hidden className="font-display flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-lg text-primary-foreground">{i + 1}</span>
                <div><p className="font-semibold">{t(`d.home.step${(i + 1) as 1 | 2 | 3}`)}</p><p className="text-foreground/75">{t(`c.home.${k}`)}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <div aria-hidden className="grid grid-cols-5 grid-rows-2 gap-3">
          <img src="/food/dasturxon.webp" alt="" loading="lazy" width={960} height={653} className="col-span-3 row-span-2 h-full w-full rounded-3xl object-cover" />
          <img src="/food/pomidor-mocarella.webp" alt="" loading="lazy" width={960} height={640} className="col-span-2 aspect-[4/3] w-full rounded-3xl object-cover" />
          <img src="/food/sabzavotli-salat.webp" alt="" loading="lazy" width={1000} height={667} className="col-span-2 aspect-[4/3] w-full rounded-3xl object-cover" />
        </div>
      </section>
    </div>
  )
}
