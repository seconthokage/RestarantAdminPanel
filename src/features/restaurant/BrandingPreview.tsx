import { MapPin, Phone } from 'lucide-react'
import { themeStyle } from '@/features/customer/theme'
import { initialOf, onColor } from '@/features/restaurants/utils'
import { useT } from '@/hooks/useT'
import type { Restaurant } from '@/types/db'

interface Props { restaurant: Pick<Restaurant, 'name' | 'slug' | 'description' | 'address' | 'phone'>; logo: string | null; cover: string | null; primary: string; secondary: string }

/** Public restaurant header as customers will see it (same colour safety as the live page), rendered with the unsaved values. */
export function BrandingPreview({ restaurant: r, logo, cover, primary, secondary }: Props) {
  const { t, formatMoney } = useT()
  const chip = 'inline-flex max-w-full items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs ring-1 ring-foreground/8'
  return (
    <div className="overflow-hidden rounded-xl border" role="group" aria-label={t('r.settings.branding.preview')}>
      <div className="tnum truncate border-b bg-sunken px-3 py-2 text-caption text-muted-foreground">/r/{r.slug}</div>
      <div className="theme-customer bg-background p-3 text-foreground" style={themeStyle(primary, secondary)}>
        {cover
          ? <img src={cover} alt="" className="aspect-[3/1] w-full rounded-2xl object-cover" />
          : <div aria-hidden className="h-24 w-full rounded-2xl" style={{ background: `linear-gradient(120deg, color-mix(in srgb, ${primary} 22%, var(--background)), color-mix(in srgb, ${primary} 6%, var(--background)))` }} />}
        <div className="relative -mt-8 flex items-start gap-3 px-3">
          {logo
            ? <img src={logo} alt="" className="size-16 shrink-0 rounded-2xl bg-card object-cover ring-4 ring-background" />
            : <span aria-hidden className="font-display flex size-16 shrink-0 items-center justify-center rounded-2xl text-2xl ring-4 ring-background" style={{ background: primary, color: onColor(primary) }}>{initialOf(r.name || '?')}</span>}
          <h3 className="font-display mt-9 min-w-0 text-2xl leading-tight text-(--brand-ink) [overflow-wrap:anywhere]">{r.name}</h3>
        </div>
        {r.description && <p className="mt-3 text-sm text-foreground/85 [overflow-wrap:anywhere]">{r.description}</p>}
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {r.address && <li className={chip}><MapPin className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{r.address}</span></li>}
          {r.phone && <li className={chip}><Phone className="size-3.5 shrink-0" aria-hidden /><span className="tnum">{r.phone}</span></li>}
        </ul>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-card p-3 ring-1 ring-foreground/8">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{t('r.settings.branding.dish')}</div>
            <div className="truncate text-xs text-muted-foreground">{t('r.settings.branding.dishText')}</div>
            <div className="tnum mt-1 text-sm font-semibold">{formatMoney(45000)}</div>
          </div>
          <span className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground">{t('r.settings.branding.orderBtn')}</span>
        </div>
      </div>
    </div>
  )
}
