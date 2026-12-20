import { ArrowUpRight, UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useT } from '@/hooks/useT'
import { initialOf, onColor } from '@/features/restaurants/utils'
import type { PublicRestaurantCard } from '@/services/types'
import { HoursStatus, todayHoursText } from './HoursStatus'

export function deliveryText(t: ReturnType<typeof useT>['t'], d: PublicRestaurantCard['delivery'], money: (n: number) => string) {
  if (!d.enabled) return t('c.delivery.none')
  return d.fee > 0 ? t('c.delivery.info', { fee: money(d.fee), min: money(d.min_order) }) : t('c.delivery.free', { min: money(d.min_order) })
}

/** The restaurant's own cover when it has one, otherwise a panel in ITS brand colour with its initial (never a stock photo). */
export function RestaurantMedia({ r, className = 'h-32' }: { r: Pick<PublicRestaurantCard, 'name' | 'cover_image_url' | 'logo_url' | 'primary_color'>; className?: string }) {
  const { t } = useT()
  if (r.cover_image_url) return <img src={r.cover_image_url} alt={t('c.rest.coverAlt', { name: r.name })} loading="lazy" width={480} height={200} className={`${className} w-full object-cover`} />
  return (
    <div aria-hidden className={`${className} relative flex w-full items-center justify-center overflow-hidden`} style={{ background: `linear-gradient(135deg, ${r.primary_color}, color-mix(in srgb, ${r.primary_color} 55%, #fff))`, color: onColor(r.primary_color) }}>
      <UtensilsCrossed className="absolute -right-4 -bottom-4 size-24 opacity-10" />
      <span className="font-display text-5xl font-semibold">{initialOf(r.name)}</span>
    </div>
  )
}

/** Restaurant card (use inside a grid <ul>). Keeps one link, the whole card. */
export function RestaurantEntry({ r, compact = false, index = 0 }: { r: PublicRestaurantCard; compact?: boolean; index?: number }) {
  const { t, formatMoney } = useT()
  return (
    <li className="rise" style={{ '--i': index } as React.CSSProperties}>
      <Link to={`/r/${r.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/8 transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_10px_28px_-12px_rgba(38,60,45,0.28)] active:scale-[0.99]">
        <RestaurantMedia r={r} className={compact ? 'h-24' : 'h-32'} />
        <span className="flex flex-1 flex-col gap-1.5 p-4">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="font-display block text-xl leading-tight text-(--brand-ink,var(--primary)) [overflow-wrap:anywhere]">{r.name}</span>
              <span className="text-sm text-muted-foreground">{r.category}</span>
            </span>
            <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <HoursStatus isOpen={r.is_open} today={r.today_hours} />
            <span className="tnum text-sm text-muted-foreground">{todayHoursText(t, r.today_hours)}</span>
          </span>
          {!compact && <span className="text-sm text-muted-foreground">{deliveryText(t, r.delivery, formatMoney)}</span>}
        </span>
      </Link>
    </li>
  )
}
