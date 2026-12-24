import { Clock, MapPin, Phone, Truck } from 'lucide-react'
import { useT } from '@/hooks/useT'
import type { PublicRestaurant } from '@/services/types'
import { initialOf, onColor } from '@/features/restaurants/utils'
import { ABOUT_ID } from './AboutBlock'
import { chip } from './Bits'
import { HoursStatus, todayHoursText } from './HoursStatus'
import { deliveryText } from './RestaurantEntry'

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The restaurant's own front door: its cover under a scrim, logo and name over it, facts as pills. */
export function RestaurantHeader({ r }: { r: PublicRestaurant }) {
  const { t, formatMoney } = useT()
  return (
    <header>
      <div className="relative -mx-4 -mt-4 flex min-h-72 items-end overflow-hidden sm:-mx-8 sm:-mt-6 sm:min-h-[26rem] sm:rounded-t-3xl">
        {r.cover_image_url
          ? <img src={r.cover_image_url} alt={t('c.rest.coverAlt', { name: r.name })} width={1600} height={900} fetchPriority="high" className="absolute inset-0 size-full object-cover" />
          : <div aria-hidden className="ikat-weave absolute inset-0" style={{ backgroundColor: `color-mix(in srgb, ${r.primary_color} 45%, var(--background))` }} />}
        <div aria-hidden className="absolute inset-0" style={{ background: 'linear-gradient(180deg, transparent 15%, color-mix(in srgb, var(--background) 70%, transparent) 55%, var(--background) 96%)' }} />
        <div className="relative flex w-full items-end gap-4 px-4 sm:gap-5 sm:px-8">
          {r.logo_url
            ? <img src={r.logo_url} alt={t('c.rest.logoAlt', { name: r.name })} width={112} height={112} className="size-20 shrink-0 rounded-2xl bg-card object-cover ring-2 ring-primary sm:size-28" />
            : <span aria-hidden className="font-display flex size-20 shrink-0 items-center justify-center rounded-2xl text-4xl ring-2 ring-primary sm:size-28 sm:text-6xl" style={{ background: r.primary_color, color: onColor(r.primary_color) }}>{initialOf(r.name)}</span>}
          <div className="min-w-0">
            <h1 className="text-4xl leading-[1.05] [overflow-wrap:anywhere] sm:text-6xl">{r.name}</h1>
            <p className="mt-1 text-base font-semibold text-(--brand-ink)">{r.category}</p>
          </div>
        </div>
      </div>
      {r.description && <p className="mt-5 max-w-2xl text-base text-foreground/85">{r.description}</p>}
      <ul className="mt-4 flex flex-wrap gap-2 text-sm">
        <li className={chip}><Clock className="size-4 shrink-0" aria-hidden /><HoursStatus isOpen={r.is_open} today={r.today_hours} /><span className="tnum text-muted-foreground">{todayHoursText(t, r.today_hours)}</span></li>
        <li className={`${chip} py-1.5`}><Truck className="size-4 shrink-0" aria-hidden />{deliveryText(t, r.delivery, formatMoney)}</li>
        {r.phone && <li><a href={`tel:${r.phone.replace(/\s/g, '')}`} className={`${chip} min-h-11 hover:bg-card`}><Phone className="size-4 shrink-0 text-primary" aria-hidden /><span className="sr-only">{t('c.rest.phone')}: </span><span className="tnum">{r.phone}</span></a></li>}
        <li>
          <a href={`#${ABOUT_ID}`} className={`${chip} min-h-11 hover:bg-card`} onClick={(e) => { e.preventDefault(); document.getElementById(ABOUT_ID)?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }) }}>
            <MapPin className="size-4 shrink-0 text-primary" aria-hidden />{t('c.rest.contactLink')}
          </a>
        </li>
      </ul>
    </header>
  )
}
