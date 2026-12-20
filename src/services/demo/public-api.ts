// Public ordering (no actor): used by the customer site (Phase 5). The server (this file) is the authority: it ignores any client price/total,
// loads products by id from the db, and checks tenancy (QR manipulation!), availability, opening hours and delivery rules.
// Phase 6: the same logic becomes an edge function / RPC with a rate limit per IP.
import { isRunning } from '@/features/promotions/policy'
import { broadcast } from '@/lib/realtime'
import type { Restaurant } from '@/types/db'
import { RuleError } from '../errors'
import type { PublicApi, PublicDish, PublicRestaurant, PublicRestaurantCard } from '../types'
import { db, makeLog, state, wait } from './auth'
import { buildOrder, isOpenNow, sha256Hex, todayHours, validTable, withNewOrder } from './orders-core'

const RATE_WINDOW_MS = 60_000
const RATE_MAX = 5
let hits: number[] = []
/** Test helper. */
export const resetPublicRateLimit = () => { hits = [] }

function activeBySlug(slug: string) {
  const r = db().restaurants.find((x) => x.slug === String(slug ?? '') && x.status === 'active')
  if (!r) throw new RuleError('restaurant_not_found')
  return r
}

function card(r: Restaurant, now = Date.now()): PublicRestaurantCard {
  return {
    slug: r.slug, name: r.name, category: r.category, description: r.description, address: r.address, logo_url: r.logo_url,
    cover_image_url: r.cover_image_url, primary_color: r.primary_color, secondary_color: r.secondary_color,
    is_open: isOpenNow(r.opening_hours, now), today_hours: todayHours(r.opening_hours, now),
    delivery: { enabled: r.delivery.enabled, fee: r.delivery.fee, min_order: r.delivery.min_order },
  }
}

/** Real numbers only: non-cancelled orders per restaurant and units sold per product. */
function popularity(d: ReturnType<typeof db>) {
  const live = new Set<string>()
  const perRestaurant = new Map<string, number>()
  for (const o of d.orders) {
    if (o.status === 'cancelled') continue
    live.add(o.id)
    perRestaurant.set(o.restaurant_id, (perRestaurant.get(o.restaurant_id) ?? 0) + 1)
  }
  const units = new Map<string, number>()
  for (const i of d.order_items) if (live.has(i.order_id)) units.set(i.product_id, (units.get(i.product_id) ?? 0) + i.quantity)
  return { perRestaurant, units }
}

function randomToken() {
  const b = new Uint8Array(24)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

export const publicApi: PublicApi = {
  async listRestaurants(filters) {
    await wait(120)
    const d = db()
    const now = Date.now()
    const search = (filters?.search ?? '').trim().toLowerCase()
    const category = (filters?.category ?? '').trim().toLowerCase()
    const { perRestaurant } = popularity(d)
    let list = d.restaurants.filter((r) => r.status === 'active')
    if (search) list = list.filter((r) => r.name.toLowerCase().includes(search) || r.category.toLowerCase().includes(search))
    if (category) list = list.filter((r) => r.category.toLowerCase() === category)
    if (filters?.openNow) list = list.filter((r) => isOpenNow(r.opening_hours, now))
    const byName = (a: Restaurant, b: Restaurant) => a.name.localeCompare(b.name)
    list = [...list].sort(filters?.sort === 'name' ? byName : (a, b) => (perRestaurant.get(b.id) ?? 0) - (perRestaurant.get(a.id) ?? 0) || byName(a, b))
    return list.map((r) => card(r, now))
  },

  async getHome() {
    await wait(150)
    const d = db()
    const now = Date.now()
    const { perRestaurant, units } = popularity(d)
    const active = d.restaurants.filter((r) => r.status === 'active')
    const featured = [...active].sort((a, b) => (perRestaurant.get(b.id) ?? 0) - (perRestaurant.get(a.id) ?? 0) || a.name.localeCompare(b.name)).slice(0, 6)
    const byId = new Map(active.map((r) => [r.id, r]))
    const activeCats = new Set(d.categories.filter((c) => c.is_active).map((c) => c.id))
    const popularDishes: PublicDish[] = d.products
      .filter((p) => p.is_available && byId.has(p.restaurant_id) && activeCats.has(p.category_id))
      .sort((a, b) => (units.get(b.id) ?? 0) - (units.get(a.id) ?? 0) || Number(b.is_popular) - Number(a.is_popular) || a.name.localeCompare(b.name))
      .slice(0, 8)
      .map((p) => ({ id: p.id, name: p.name, description: p.description, price: p.price, image_url: p.image_url, restaurant_name: byId.get(p.restaurant_id)!.name, restaurant_slug: byId.get(p.restaurant_id)!.slug }))
    return { featured: featured.map((r) => card(r, now)), popularDishes }
  },

  async getRestaurantBySlug(slug) {
    await wait(150)
    const r = activeBySlug(slug)
    const d = db()
    const restaurant: PublicRestaurant = {
      id: r.id, name: r.name, slug: r.slug, logo_url: r.logo_url, cover_image_url: r.cover_image_url, description: r.description,
      primary_color: r.primary_color, secondary_color: r.secondary_color, address: r.address, phone: r.phone, social_links: r.social_links,
      opening_hours: r.opening_hours, delivery: r.delivery, is_open: isOpenNow(r.opening_hours),
      category: r.category, today_hours: todayHours(r.opening_hours),
    }
    const categories = d.categories.filter((c) => c.restaurant_id === r.id && c.is_active).sort((a, b) => a.sort_order - b.sort_order)
    const ok = new Set(categories.map((c) => c.id))
    const now = Date.now()
    return {
      restaurant, categories, products: d.products.filter((p) => p.restaurant_id === r.id && p.is_available && ok.has(p.category_id)),
      promotions: d.promotions.filter((p) => p.restaurant_id === r.id && isRunning(p, now)),
    }
  },

  async resolveTable(slug, tableId) {
    await wait(80)
    const r = activeBySlug(slug)
    const t = validTable(db(), r.id, tableId)
    return { id: t.id, name: t.name, capacity: t.capacity }
  },

  async createOrder(input) {
    await wait(250)
    const now = Date.now()
    hits = hits.filter((h) => now - h < RATE_WINDOW_MS)
    if (hits.length >= RATE_MAX) throw new RuleError('rate_limited')
    hits.push(now)
    const r = activeBySlug(input.slug)
    if (!isOpenNow(r.opening_hours, now)) throw new RuleError('restaurant_closed')
    const { order, items } = buildOrder(db(), {
      restaurant: r, type: input.type, tableId: input.tableId, items: input.items, name: input.customer?.name, phone: input.customer?.phone,
      address: input.customer?.address, instructions: input.customer?.instructions, notes: input.notes, createdBy: null,
    })
    const token = randomToken()
    const hash = await sha256Hex(token)
    state().setDb((s) => ({
      ...withNewOrder(s, order, items, hash),
      activity: [makeLog({ id: 'public', name: 'Mehmon' }, 'order.created', 'order', order.id, r.id, { number: order.number, type: order.type, total: order.total, channel: 'public' }), ...s.activity],
    }))
    broadcast('orders', r.id, true)
    if (order.table_id) broadcast('tables', r.id)
    return { orderId: order.id, number: order.number, trackingToken: token }
  },

  async trackOrder(orderId, trackingToken) {
    await wait(100)
    const hash = await sha256Hex(String(trackingToken ?? ''))
    const d = db()
    const row = d.order_tracking.find((t) => t.order_id === orderId)
    // Same error for "no such order" and "wrong token": never reveal which orders exist.
    if (!row || row.token_hash !== hash) throw new RuleError('tracking_invalid')
    const o = d.orders.find((x) => x.id === orderId)
    if (!o) throw new RuleError('tracking_invalid')
    return {
      number: o.number, status: o.status, type: o.type, created_at: o.created_at,
      restaurant_name: d.restaurants.find((r) => r.id === o.restaurant_id)?.name ?? '', cancel_reason: o.cancel_reason,
      items: d.order_items.filter((i) => i.order_id === o.id).map((i) => ({ name: i.name_snapshot, quantity: i.quantity, unit_price: i.unit_price })),
      subtotal: o.subtotal, discount: o.discount, delivery_fee: o.delivery_fee, total: o.total, history: o.status_history.map((h) => ({ status: h.status, at: h.at })),
    }
  },
}
