import { MapPin, Navigation, Phone, Truck } from 'lucide-react'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { PublicRestaurant } from '@/services/types'
import type { Weekday } from '@/types/db'
import { panel } from './Bits'
import { weekdayAt } from './hours'

export const ABOUT_ID = 'about'

const WEEK: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const safeHref = (u: string) => (/^https?:\/\//i.test(u) ? u : null)
const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
const outline = 'inline-flex min-h-11 items-center gap-2 rounded-full border border-input px-5 text-sm font-semibold hover:border-primary hover:bg-tint'

/** How to reach the restaurant: address with map search links, phone, the week's hours and delivery terms. */
export function AboutBlock({ r }: { r: PublicRestaurant }) {
  const { t, formatMoney } = useT()
  const today = weekdayAt()
  const place = encodeURIComponent(r.address)
  const links = Object.entries(r.social_links).map(([k, v]) => [k, safeHref(v)] as const).filter((x): x is [string, string] => !!x[1])
  const d = r.delivery
  return (
    <section id={ABOUT_ID} aria-labelledby="about-h" className="reveal mt-16 scroll-mt-4">
      <div aria-hidden className="ikat-band mb-8" />
      <h2 id="about-h" className="text-3xl tracking-tight sm:text-4xl">{t('c.rest.about')}</h2>
      <div className="mt-6 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <div className={cn(panel, 'space-y-6')}>
          {r.address && (
            <div>
              <h3 className="flex items-center gap-2 text-sm text-muted-foreground"><MapPin className="size-4 text-primary" aria-hidden />{t('c.rest.address')}</h3>
              <address className="font-display mt-1 text-2xl not-italic leading-snug [overflow-wrap:anywhere]">{r.address}</address>
              <p className="mt-3 text-sm font-semibold">{t('c.rest.findRoute')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <a className={outline} href={`https://www.google.com/maps/search/?api=1&query=${place}`} target="_blank" rel="noopener noreferrer"><Navigation className="size-4 text-primary" aria-hidden />Google Maps</a>
                <a className={outline} href={`https://yandex.uz/maps/?text=${place}`} target="_blank" rel="noopener noreferrer"><Navigation className="size-4 text-primary" aria-hidden />{t('c.rest.yandexMaps')}</a>
              </div>
            </div>
          )}
          {r.phone && (
            <div>
              <h3 className="text-sm text-muted-foreground">{t('c.rest.phone')}</h3>
              <a href={`tel:${r.phone.replace(/\s/g, '')}`} className="tnum mt-2 inline-flex min-h-12 items-center gap-3 rounded-full bg-primary px-6 text-lg font-bold text-primary-foreground transition-[transform,filter] duration-150 hover:brightness-110 active:scale-[0.97]">
                <Phone className="size-5" aria-hidden />{r.phone}
              </a>
            </div>
          )}
          {d.enabled && (
            <div>
              <h3 className="flex items-center gap-2 text-sm text-muted-foreground"><Truck className="size-4 text-primary" aria-hidden />{t('c.rest.delivering')}</h3>
              <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2">
                <div><dt className="text-sm text-muted-foreground">{t('c.rest.fee')}</dt><dd className="tnum font-bold">{d.fee > 0 ? formatMoney(d.fee) : t('c.rest.free')}</dd></div>
                <div><dt className="text-sm text-muted-foreground">{t('c.rest.minOrder')}</dt><dd className="tnum font-bold">{formatMoney(d.min_order)}</dd></div>
              </dl>
            </div>
          )}
          {links.length > 0 && (
            <div>
              <h3 className="text-sm text-muted-foreground">{t('c.rest.social')}</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {links.map(([k, href]) => <li key={k}><a href={href} target="_blank" rel="noopener noreferrer" className={outline}><span className="capitalize">{k}</span><span className="sr-only"> ({hostOf(href)})</span></a></li>)}
              </ul>
            </div>
          )}
        </div>
        <div className={panel}>
          <h3 className="font-display text-2xl">{t('c.rest.weekHours')}</h3>
          <table className="mt-3 w-full text-sm">
            <tbody>
              {WEEK.map((day) => {
                const h = r.opening_hours[day]
                const now = day === today
                return (
                  <tr key={day} aria-current={now ? 'date' : undefined} className={cn(now && 'bg-primary font-bold text-primary-foreground')}>
                    <th scope="row" className={cn('rounded-l-xl px-3 py-3 text-left', !now && 'font-medium')}>{t(`c.days.${day}`)}{now && <span className="font-medium"> · {t('c.rest.today')}</span>}</th>
                    <td className="tnum rounded-r-xl px-3 py-3 text-right">{!h || h.closed ? t('c.rest.dayOff') : `${h.open}–${h.close}`}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
