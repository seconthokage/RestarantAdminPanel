import { beforeEach, describe, expect, it } from 'vitest'
import type { Product } from '@/types/db'
import { cartCount, MAX_LINES, MAX_QTY, priceLines, useCartStore, resolveOrderType } from './cart'

const s = () => useCartStore.getState()
const product = (id: string, price: number): Product => ({
  id, restaurant_id: 'r', category_id: 'c', name: id, description: '', price, image_url: null, is_available: true, is_popular: false, created_at: '', updated_at: '',
})

beforeEach(() => s().clear())

describe('cart restaurant rule', () => {
  it('adds to one restaurant and merges repeated dishes', () => {
    expect(s().add('a', 'A', 'p1')).toBe('ok')
    expect(s().add('a', 'A', 'p1')).toBe('ok')
    expect(s().lines).toEqual([{ productId: 'p1', quantity: 2, notes: '' }])
  })
  it('asks before switching restaurant and keeps the old cart until confirmed', () => {
    s().add('a', 'A', 'p1')
    expect(s().add('b', 'B', 'q1')).toBe('conflict')
    expect(s().slug).toBe('a')
    expect(s().pending).toEqual({ slug: 'b', restaurantName: 'B', productId: 'q1' })
    s().clearPending()
    expect(s().lines).toHaveLength(1)
    s().add('b', 'B', 'q1')
    s().confirmPending()
    expect(s().slug).toBe('b')
    expect(s().lines).toEqual([{ productId: 'q1', quantity: 1, notes: '' }])
    expect(s().pending).toBeNull()
  })
  it('switches freely when the cart is empty', () => {
    s().setTable('a', 'A', 't1', 'Stol 1')
    expect(s().add('b', 'B', 'q1')).toBe('ok')
    expect(s().slug).toBe('b')
    expect(s().tableId).toBeNull()
  })
  it('ignores a table of another restaurant while the cart has dishes', () => {
    s().add('a', 'A', 'p1')
    s().setTable('b', 'B', 't9', 'Stol 9')
    expect(s().tableId).toBeNull()
    s().setTable('a', 'A', 't1', 'Stol 1')
    expect(s().tableName).toBe('Stol 1')
  })
})

describe('cart limits', () => {
  it('clamps quantity to 1..50 and removes at 0', () => {
    s().add('a', 'A', 'p1')
    s().setQuantity('p1', 999)
    expect(s().lines[0].quantity).toBe(MAX_QTY)
    s().add('a', 'A', 'p1', 5)
    expect(s().lines[0].quantity).toBe(MAX_QTY)
    s().setQuantity('p1', 0)
    expect(s().lines).toHaveLength(0)
  })
  it('allows at most 30 lines', () => {
    for (let i = 0; i < MAX_LINES; i++) expect(s().add('a', 'A', `p${i}`)).toBe('ok')
    expect(s().add('a', 'A', 'extra')).toBe('limit')
    expect(s().add('a', 'A', 'p0')).toBe('ok')
    expect(s().lines).toHaveLength(MAX_LINES)
  })
  it('limits notes to 120 characters', () => {
    s().add('a', 'A', 'p1')
    s().setNotes('p1', 'x'.repeat(300))
    expect(s().lines[0].notes).toHaveLength(120)
  })
})

describe('totals', () => {
  it('uses menu prices only and flags missing products', () => {
    s().add('a', 'A', 'p1', 2)
    s().add('a', 'A', 'p2', 1)
    const priced = priceLines(s().lines, [product('p1', 10000), product('p2', 5500)])
    expect(priced.subtotal).toBe(25500)
    expect(priced.hasUnavailable).toBe(false)
    expect(cartCount(s().lines)).toBe(3)
    const stale = priceLines(s().lines, [product('p1', 12000)])
    expect(stale.subtotal).toBe(24000)
    expect(stale.hasUnavailable).toBe(true)
    expect(stale.items[1].product).toBeNull()
  })
})

describe('resolveOrderType', () => {
  it('never prices as dine-in without a scanned table (a dine-in promotion must not show and then vanish at checkout)', () => {
    expect(resolveOrderType(null, false, true)).toBe('delivery')
    expect(resolveOrderType('dine_in', false, true)).toBe('delivery')
  })
  it('keeps a possible choice, else falls back to the table', () => {
    expect(resolveOrderType('delivery', true, true)).toBe('delivery')
    expect(resolveOrderType('delivery', true, false)).toBe('dine_in')
    expect(resolveOrderType(null, true, true)).toBe('dine_in')
  })
})
