import { Clock, MapPin, Phone } from 'lucide-react'
import { useT } from '@/hooks/useT'
import type { PublicRestaurant } from '@/services/types'
import { initialOf, onColor } from '@/features/restaurants/utils'
import { chip } from './Bits'
import { HoursStatus, todayHoursText } from './HoursStatus'
import { deliveryText } from './RestaurantEntry'

const safeHref = (u: string) => (/^https?:\/\//i.test(u) ? u : null)
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }

/** The restaurant's own world: its cover or brand-colour panel, logo, name in the display face, facts as soft pills. */
export function RestaurantHeader({ r }: { r: PublicRestaurant }) {
  const { t, formatMoney } = useT()
  const links = Object.entries(r.social_links).map(([k, v]) => [k, safeHref(v)] as const).filter((x): x is [string, string] => !!x[1])
  return (
    <header>
      <div className="relative overflow-hidden rounded-3xl">
        {r.cover_image_url
          ? <img src={r.cover_image_url} alt={t('c.rest.coverAlt', { name: r.name })} width={1200} height={400} className="aspect-[2/1] max-h-72 w-full object-cover sm:aspect-[3/1]" />
          : <div aria-hidden className="h-28 w-full sm:h-36" style={{ background: `linear-gradient(120deg, color-mix(in srgb, ${r.primary_color} 22%, var(--background)), color-mix(in srgb, ${r.primary_color} 6%, var(--background)))` }} />}
      </div>
      <div className="relative -mt-10 flex items-start gap-4 px-4 sm:-mt-12 sm:px-6">
        {r.logo_url
          ? <img src={r.logo_url} alt={t('c.rest.logoAlt', { name: r.name })} width={96} height={96} className="size-20 shrink-0 rounded-2xl bg-card object-cover ring-4 ring-background sm:size-24" />
          : <span aria-hidden className="font-display flex size-20 shrink-0 items-center justify-center rounded-2xl text-4xl ring-4 ring-background sm:size-24" style={{ background: r.primary_color, color: onColor(r.primary_color) }}>{initialOf(r.name)}</span>}
        <div className="mt-10 min-w-0 sm:mt-12">
          <h1 className="text-3xl leading-tight text-(--brand-ink) [overflow-wrap:anywhere] sm:text-5xl">{r.name}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{r.category}</p>
        </div>
      </div>
      {r.description && <p className="mt-5 max-w-2xl text-base text-foreground/85">{r.description}</p>}
      <ul className="mt-4 flex flex-wrap gap-2 text-sm">
        <li className={chip}><Clock className="size-4 shrink-0" aria-hidden /><HoursStatus isOpen={r.is_open} today={r.today_hours} /><span className="tnum text-muted-foreground">{todayHoursText(t, r.today_hours)}</span></li>
        {r.address && <li className={chip}><MapPin className="size-4 shrink-0" aria-hidden /><span><span className="sr-only">{t('c.rest.address')}: </span>{r.address}</span></li>}
        {r.phone && <li className={chip}><Phone className="size-4 shrink-0" aria-hidden /><a href={`tel:${r.phone.replace(/\s/g, '')}`} className="tnum inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-0"><span className="sr-only">{t('c.rest.phone')}: </span>{r.phone}</a></li>}
        <li className={chip}>{deliveryText(t, r.delivery, formatMoney)}</li>
        {links.map(([k, href]) => <li key={k} className={chip}><a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-0"><span className="capitalize">{k}</span><span className="sr-only"> ({hostOf(href)})</span></a></li>)}
      </ul>
    </header>
  )
}
