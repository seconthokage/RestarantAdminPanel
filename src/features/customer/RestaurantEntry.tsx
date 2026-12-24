import { ArrowUpRight, Truck, UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useT } from '@/hooks/useT'
import { initialOf, onColor } from '@/features/restaurants/utils'
import { cn } from '@/lib/utils'
import type { PublicRestaurantCard } from '@/services/types'
import { HoursStatus, todayHoursText } from './HoursStatus'

export function deliveryText(t: ReturnType<typeof useT>['t'], d: PublicRestaurantCard['delivery'], money: (n: number) => string) {
  if (!d.enabled) return t('c.delivery.none')
  return d.fee > 0 ? t('c.delivery.info', { fee: money(d.fee), min: money(d.min_order) }) : t('c.delivery.free', { min: money(d.min_order) })
}

/** The restaurant's own cover when it has one, otherwise a panel in ITS brand colour with its initial (never a stock photo). */
export function RestaurantMedia({ r, className = 'h-32' }: { r: Pick<PublicRestaurantCard, 'name' | 'cover_image_url' | 'logo_url' | 'primary_color'>; className?: string }) {
  const { t } = useT()
  if (r.cover_image_url) return <img src={r.cover_image_url} alt={t('c.rest.coverAlt', { name: r.name })} loading="lazy" width={800} height={450} className={cn('w-full object-cover', className)} />
  return (
    <div aria-hidden className={cn('relative flex w-full items-center justify-center overflow-hidden', className)} style={{ background: `linear-gradient(135deg, ${r.primary_color}, color-mix(in srgb, ${r.primary_color} 45%, #1a120e))`, color: onColor(r.primary_color) }}>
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
      <Link to={`/r/${r.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl bg-card transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_22px_34px_-18px_rgba(0,0,0,0.75)] active:scale-[0.99]">
        <span className="relative block overflow-hidden">
          <RestaurantMedia r={r} className="block aspect-[16/9] transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:group-hover:scale-100" />
          <span aria-hidden className="absolute inset-0 bg-linear-to-t from-card via-transparent to-transparent" />
          <span className="absolute left-3 top-3 rounded-full bg-background/90 px-3 py-1"><HoursStatus isOpen={r.is_open} today={r.today_hours} /></span>
        </span>
        <span className="flex flex-1 flex-col gap-1.5 p-4 pt-1">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <span className="font-display block text-2xl leading-tight [overflow-wrap:anywhere]">{r.name}</span>
              <span className="text-sm text-muted-foreground">{r.category}<span className="tnum"> · {todayHoursText(t, r.today_hours)}</span></span>
            </span>
            <ArrowUpRight className="mt-1.5 size-5 shrink-0 text-primary transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
          </span>
          {!compact && (
            <span className="mt-auto flex items-start gap-2 pt-1 text-sm text-muted-foreground"><Truck className="mt-0.5 size-4 shrink-0" aria-hidden />{deliveryText(t, r.delivery, formatMoney)}</span>
          )}
        </span>
      </Link>
    </li>
  )
}
