import type { TKey } from '@/lib/i18n'
import type { Promotion } from '@/types/db'

const SCOPE = { all: 'dr.promo.scopeAll', dine_in: 'dr.promo.scopeDineIn', delivery: 'dr.promo.scopeDelivery' } as const

/** The promotion's rule as a sentence; null while the numbers are not usable yet (half-filled form). */
export function conditionText(
  p: Pick<Promotion, 'discount_percent' | 'min_order' | 'order_type'>,
  t: (key: TKey, vars?: Record<string, string | number>) => string,
  formatMoney: (n: number) => string,
): string | null {
  if (!Number.isInteger(p.discount_percent) || p.discount_percent < 1 || p.discount_percent > 90) return null
  if (!Number.isInteger(p.min_order) || p.min_order < 0) return null
  const base = t('dr.promo.sentence', { pct: p.discount_percent, scope: t(SCOPE[p.order_type]) })
  return p.min_order > 0 ? `${base} ${t('dr.promo.minSentence', { amount: formatMoney(p.min_order) })}` : base
}
