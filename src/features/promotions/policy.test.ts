import { describe, expect, it } from 'vitest'
import type { Promotion } from '@/types/db'
import { bestPromotion, isRunning, promotionStatus } from './policy'

const NOW = Date.parse('2026-06-15T12:00:00Z')
const day = (n: number) => new Date(NOW + n * 86_400_000).toISOString()
const promo = (over: Partial<Promotion> = {}): Promotion => ({
  id: 'p', restaurant_id: 'r', title: 'T', description: '', discount_percent: 10, min_order: 0, order_type: 'all',
  starts_at: day(-1), ends_at: null, is_active: true, created_at: day(-5), updated_at: day(-5), ...over,
})
const pick = (ps: Promotion[], subtotal = 100_000, type: 'dine_in' | 'delivery' = 'dine_in') => bestPromotion(ps, { subtotal, type, now: NOW })

describe('promotion window', () => {
  it('is running only while active and inside [starts_at, ends_at)', () => {
    expect(isRunning(promo(), NOW)).toBe(true)
    expect(isRunning(promo({ is_active: false }), NOW)).toBe(false)
    expect(promotionStatus(promo({ starts_at: day(1) }), NOW)).toBe('scheduled')
    expect(promotionStatus(promo({ ends_at: day(-0.5) }), NOW)).toBe('ended')
    expect(isRunning(promo({ ends_at: new Date(NOW).toISOString() }), NOW)).toBe(false)
    expect(isRunning(promo({ starts_at: new Date(NOW).toISOString() }), NOW)).toBe(true)
  })
})

describe('bestPromotion', () => {
  it('floors the discount and ignores a non-running promotion', () => {
    expect(pick([promo({ discount_percent: 15 })], 99_999)?.discount).toBe(14_999)
    expect(pick([promo({ is_active: false })])).toBeNull()
  })
  it('picks the largest discount', () => {
    const r = pick([promo({ id: 'a', discount_percent: 10 }), promo({ id: 'b', discount_percent: 20 }), promo({ id: 'c', discount_percent: 5 })])
    expect(r?.promotion.id).toBe('b')
    expect(r?.discount).toBe(20_000)
  })
  it('breaks a tie with the earliest created_at', () => {
    const r = pick([promo({ id: 'late', created_at: day(-1) }), promo({ id: 'early', created_at: day(-9) }), promo({ id: 'mid', created_at: day(-3) })])
    expect(r?.promotion.id).toBe('early')
  })
  it('respects min_order (inclusive)', () => {
    expect(pick([promo({ min_order: 100_001 })])).toBeNull()
    expect(pick([promo({ min_order: 100_000 })])?.discount).toBe(10_000)
  })
  it('respects order_type', () => {
    expect(pick([promo({ order_type: 'delivery' })], 100_000, 'dine_in')).toBeNull()
    expect(pick([promo({ order_type: 'delivery' })], 100_000, 'delivery')).not.toBeNull()
    expect(pick([promo({ order_type: 'all' })], 100_000, 'delivery')).not.toBeNull()
  })
})
