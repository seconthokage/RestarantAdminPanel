// Pure promotion rules. Used by the demo service (authoritative) AND by cart/checkout (preview only; the server recomputes).
import type { OrderType, Promotion } from '@/types/db'

export type PromotionStatus = 'running' | 'scheduled' | 'ended' | 'off'

export function promotionStatus(p: Pick<Promotion, 'is_active' | 'starts_at' | 'ends_at'>, now = Date.now()): PromotionStatus {
  if (!p.is_active) return 'off'
  if (new Date(p.starts_at).getTime() > now) return 'scheduled'
  if (p.ends_at && new Date(p.ends_at).getTime() <= now) return 'ended'
  return 'running'
}

export const isRunning = (p: Pick<Promotion, 'is_active' | 'starts_at' | 'ends_at'>, now = Date.now()) => promotionStatus(p, now) === 'running'

export const discountOf = (subtotal: number, percent: number) => Math.floor((subtotal * percent) / 100)

/** Largest discount wins; a tie goes to the earliest created_at. */
export function bestPromotion(
  promotions: readonly Promotion[],
  o: { subtotal: number; type: OrderType; now?: number },
): { promotion: Promotion; discount: number } | null {
  let best: { promotion: Promotion; discount: number } | null = null
  for (const p of promotions) {
    if (!isRunning(p, o.now) || (p.order_type !== 'all' && p.order_type !== o.type) || o.subtotal < p.min_order) continue
    const discount = discountOf(o.subtotal, p.discount_percent)
    if (!best || discount > best.discount || (discount === best.discount && p.created_at < best.promotion.created_at)) best = { promotion: p, discount }
  }
  return best
}
