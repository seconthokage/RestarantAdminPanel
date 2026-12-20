import type { Locale } from './i18n'

// Chrome ships no Uzbek month names or grouping ("2026 M12 19", "39,000"), so Uzbek dates are built by hand.
const UZ_MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek']
const pad = (n: number) => String(n).padStart(2, '0')

/** Uzbek and Russian both group digits with a no-break space. */
const num = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })
export const formatNumber = (n: number) => num.format(n)

export function formatDate(locale: Locale, iso: string, withTime = false) {
  const d = new Date(iso)
  if (locale === 'ru') return new Intl.DateTimeFormat('ru-RU', withTime ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(d)
  const date = `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}, ${d.getFullYear()}`
  return withTime ? `${date}, ${pad(d.getHours())}:${pad(d.getMinutes())}` : date
}

/** Chart axis label for "YYYY-MM" or "YYYY-MM-DD". */
export function formatChartDate(locale: Locale, date: string) {
  const monthly = date.length === 7
  if (locale === 'ru') return new Intl.DateTimeFormat('ru-RU', monthly ? { month: 'short', year: '2-digit', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${monthly ? `${date}-01` : date}T00:00:00Z`))
  const [y, m, d] = date.split('-')
  const month = UZ_MONTHS[Number(m) - 1]
  return monthly ? `${month} ${y.slice(2)}` : `${Number(d)}-${month}`
}
