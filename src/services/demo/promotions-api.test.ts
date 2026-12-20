import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const mem = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() },
    configurable: true,
  })
})

import { useSession } from '@/stores/session'
import { ForbiddenError, RuleError } from '../errors'
import { ordersApi } from './orders-api'
import { publicApi, resetPublicRateLimit } from './public-api'
import { restaurantApi as api } from './restaurant'
import { useDemoStore } from './store'

const db = () => useDemoStore.getState().db
const signIn = (name: string) => useSession.setState({ user: db().profiles.find((p) => p.full_name === name)! })
const A = () => db().restaurants[0]
const B = () => db().restaurants[1]
const asOwner = (r: { owner_id: string }) => useSession.setState({ user: db().profiles.find((p) => p.id === r.owner_id)! })
const input = { title: 'Test aksiya', description: '', discount_percent: 20, min_order: 0, order_type: 'all' as const, starts_at: new Date(Date.now() - 1000).toISOString(), ends_at: null, is_active: true }
const open = () => useDemoStore.getState().setDb((d) => ({
  ...d, restaurants: d.restaurants.map((r) => ({ ...r, opening_hours: Object.fromEntries(Object.keys(r.opening_hours).map((k) => [k, { open: '00:00', close: '23:59', closed: false }])) as typeof r.opening_hours })),
}))

beforeEach(() => {
  useDemoStore.getState().reset()
  useSession.setState({ user: null })
  resetPublicRateLimit()
  open()
})

describe('promotion CRUD', () => {
  it('owner creates, updates and deletes; each is logged', async () => {
    asOwner(A())
    const p = await api.createPromotion(A().id, input)
    expect((await api.updatePromotion(A().id, p.id, { discount_percent: 30 })).discount_percent).toBe(30)
    await api.deletePromotion(A().id, p.id)
    expect((await api.listPromotions(A().id)).some((x) => x.id === p.id)).toBe(false)
    const actions = db().activity.map((a) => a.action)
    for (const a of ['promotion.created', 'promotion.updated', 'promotion.deleted']) expect(actions).toContain(a)
  })

  it('rejects invalid input', async () => {
    asOwner(A())
    for (const bad of [{ discount_percent: 0 }, { discount_percent: 91 }, { discount_percent: 1.5 }, { title: 'x' }, { min_order: -1 }, { min_order: 10_000_001 }, { order_type: 'pickup' }, { ends_at: input.starts_at }]) {
      await expect(api.createPromotion(A().id, { ...input, ...bad } as never)).rejects.toMatchObject({ code: 'invalid_input' })
    }
  })
})

describe('promotion tenant isolation and permission', () => {
  it('owner of A cannot touch B', async () => {
    asOwner(A())
    const foreign = await (async () => { asOwner(B()); const p = await api.createPromotion(B().id, input); asOwner(A()); return p })()
    await expect(api.listPromotions(B().id)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(api.createPromotion(B().id, input)).rejects.toBeInstanceOf(ForbiddenError)
    // Own restaurant id with a foreign promotion id: not found, nothing changes.
    await expect(api.updatePromotion(A().id, foreign.id, { title: 'Hacked' })).rejects.toMatchObject({ code: 'not_found' })
    await expect(api.deletePromotion(A().id, foreign.id)).rejects.toMatchObject({ code: 'not_found' })
    expect(db().promotions.find((p) => p.id === foreign.id)?.title).toBe(input.title)
  })

  it('needs promotions.manage', async () => {
    signIn('Doniyor Xolmatov') // waiter
    await expect(api.listPromotions(A().id)).rejects.toBeInstanceOf(ForbiddenError)
    await expect(api.createPromotion(A().id, input)).rejects.toBeInstanceOf(ForbiddenError)
    useSession.setState({ user: null })
    await expect(api.listPromotions(A().id)).rejects.toThrow()
  })
})

describe('discount on orders', () => {
  const dish = () => db().products.find((p) => p.restaurant_id === A().id && p.is_available)!
  const place = () => publicApi.createOrder({ slug: A().slug, type: 'delivery', items: [{ productId: dish().id, quantity: 3 }], customer: { name: 'Aziz', phone: '+998901234567', address: 'Navoiy 1-uy' } })

  it('applies the best running promotion and recomputes total server-side', async () => {
    useDemoStore.getState().setDb((d) => ({ ...d, promotions: [] }))
    asOwner(A())
    await api.createPromotion(A().id, { ...input, title: 'Katta', discount_percent: 25 })
    await api.createPromotion(A().id, { ...input, title: 'Kichik', discount_percent: 5 })
    await api.createPromotion(A().id, { ...input, title: 'Tugagan', discount_percent: 80, starts_at: new Date(Date.now() - 9e6).toISOString(), ends_at: new Date(Date.now() - 1e6).toISOString() })
    const r = await place()
    const o = db().orders.find((x) => x.id === r.orderId)!
    const best = db().promotions.find((p) => p.title === 'Katta')!
    expect(o.discount).toBe(Math.floor((o.subtotal * 25) / 100))
    expect(o.promotion_id).toBe(best.id)
    expect(o.total).toBe(o.subtotal - o.discount + o.delivery_fee)
    expect((await publicApi.trackOrder(r.orderId, r.trackingToken)).discount).toBe(o.discount)
    // Deleting the promotion leaves the order untouched.
    await api.deletePromotion(A().id, best.id)
    expect(db().orders.find((x) => x.id === r.orderId)!.discount).toBe(o.discount)
  })

  it('no promotion -> discount 0; staff orders get it too; public menu lists only running ones', async () => {
    useDemoStore.getState().setDb((d) => ({ ...d, promotions: [] }))
    const o0 = db().orders.length
    const r = await place()
    expect(db().orders.find((x) => x.id === r.orderId)).toMatchObject({ discount: 0, promotion_id: null })
    expect(db().orders.length).toBe(o0 + 1)
    asOwner(A())
    await api.createPromotion(A().id, { ...input, discount_percent: 10 })
    await api.createPromotion(A().id, { ...input, title: 'Kelgusi', starts_at: new Date(Date.now() + 9e6).toISOString() })
    await api.createPromotion(A().id, { ...input, title: 'Oʻchiq', is_active: false })
    expect((await publicApi.getRestaurantBySlug(A().slug)).promotions.map((p) => p.title)).toEqual([input.title])
    const staff = await ordersApi.createStaffOrder(A().id, { type: 'delivery', items: [{ productId: dish().id, quantity: 2 }], customerName: 'Aziz', customerPhone: '+998901234567', deliveryAddress: 'Navoiy 1-uy' })
    expect(staff.discount).toBe(Math.floor((staff.subtotal * 10) / 100))
  })

  it('delivery minimum is checked before the discount', async () => {
    useDemoStore.getState().setDb((d) => ({ ...d, promotions: [], restaurants: d.restaurants.map((r) => (r.id === A().id ? { ...r, delivery: { ...r.delivery, enabled: true, min_order: dish().price * 3 } } : r)) }))
    asOwner(A())
    await api.createPromotion(A().id, { ...input, discount_percent: 90 })
    await place() // subtotal == min_order: passes although the discounted total is far below it
    await expect(publicApi.createOrder({ slug: A().slug, type: 'delivery', items: [{ productId: dish().id, quantity: 2 }], customer: { name: 'Aziz', phone: '+998901234567', address: 'Navoiy 1-uy' } }))
      .rejects.toBeInstanceOf(RuleError)
  })
})
