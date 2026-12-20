// Shared order construction used by BOTH staff ordering and public ordering. Server-side authority: prices, totals and ownership are
// always recomputed from the db; nothing the client sends about money or tenancy is trusted.
import { isActiveStatus } from '@/features/orders/policy'
import { bestPromotion } from '@/features/promotions/policy'
import type { Order, OrderItem, Restaurant, RestaurantTable, Weekday } from '@/types/db'
import { RuleError } from '../errors'
import type { OrderLineInput } from '../types'
import type { DemoDb } from './seed'

export const PHONE_RE = /^\+998\d{9}$/
export const MAX_LINES = 30
export const MAX_QTY = 50
const WEEKDAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
/** Uzbekistan has no DST: UTC+5. */
const TZ_OFFSET_MS = 5 * 3_600_000

export function isOpenNow(hours: Restaurant['opening_hours'], now = Date.now()): boolean {
  const local = new Date(now + TZ_OFFSET_MS)
  const h = hours[WEEKDAYS[local.getUTCDay()]]
  if (!h || h.closed) return false
  const cur = local.getUTCHours() * 60 + local.getUTCMinutes()
  const mins = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5))
  return cur >= mins(h.open) && cur < mins(h.close)
}

/** Today's hours entry in Uzbekistan time. */
export function todayHours(hours: Restaurant['opening_hours'], now = Date.now()) {
  const h = hours[WEEKDAYS[new Date(now + TZ_OFFSET_MS).getUTCDay()]]
  return { open: h?.open ?? '00:00', close: h?.close ?? '00:00', closed: !h || h.closed }
}

export interface OrderDraft {
  restaurant: Restaurant
  type: Order['type']
  tableId?: string | null
  items: OrderLineInput[]
  name?: string
  phone?: string
  address?: string
  instructions?: string
  notes?: string
  createdBy: string | null
}

const clean = (v: string | undefined, max: number) => (v ?? '').trim().slice(0, max)

export const nextNumber = (d: Pick<DemoDb, 'orders'>, restaurantId: string) =>
  d.orders.reduce((m, o) => (o.restaurant_id === restaurantId ? Math.max(m, o.number) : m), 0) + 1

/** Table must belong to the restaurant AND be active. */
export function validTable(d: Pick<DemoDb, 'tables'>, restaurantId: string, tableId: string | null | undefined): RestaurantTable {
  const t = tableId ? d.tables.find((x) => x.id === tableId && x.restaurant_id === restaurantId && x.is_active) : undefined
  if (!t) throw new RuleError('table_invalid')
  return t
}

export function buildOrder(d: DemoDb, draft: OrderDraft, now = new Date()): { order: Order; items: OrderItem[] } {
  const r = draft.restaurant
  if (draft.type !== 'dine_in' && draft.type !== 'delivery') throw new RuleError('invalid_input')
  if (!Array.isArray(draft.items) || draft.items.length === 0) throw new RuleError('items_required')
  if (draft.items.length > MAX_LINES) throw new RuleError('too_many_lines')
  const table = draft.type === 'dine_in' ? validTable(d, r.id, draft.tableId) : null
  const name = clean(draft.name, 60)
  const phone = clean(draft.phone, 20)
  const address = clean(draft.address, 200)
  if (draft.type === 'delivery') {
    if (!r.delivery.enabled) throw new RuleError('delivery_disabled')
    if (name.length < 2 || !PHONE_RE.test(phone) || address.length < 5) throw new RuleError('delivery_fields')
  } else if (phone && !PHONE_RE.test(phone)) throw new RuleError('delivery_fields')

  const orderId = crypto.randomUUID()
  const items: OrderItem[] = []
  let subtotal = 0
  for (const line of draft.items) {
    const q = line?.quantity
    if (!Number.isInteger(q) || q < 1 || q > MAX_QTY) throw new RuleError('invalid_quantity')
    const p = d.products.find((x) => x.id === line.productId && x.restaurant_id === r.id)
    if (!p) throw new RuleError('product_invalid')
    if (!p.is_available) throw new RuleError('product_unavailable')
    subtotal += p.price * q
    items.push({
      id: crypto.randomUUID(), order_id: orderId, restaurant_id: r.id, product_id: p.id, name_snapshot: p.name, unit_price: p.price,
      quantity: q, notes: clean(line.notes ?? '', 120) || null,
    })
  }
  // Minimum is checked on the subtotal BEFORE the discount. The client never sends a discount: it is recomputed here.
  if (draft.type === 'delivery' && subtotal < r.delivery.min_order) throw new RuleError('below_min_order')
  const fee = draft.type === 'delivery' ? r.delivery.fee : 0
  const promo = bestPromotion(d.promotions.filter((p) => p.restaurant_id === r.id), { subtotal, type: draft.type, now: now.getTime() })
  const discount = promo?.discount ?? 0
  const at = now.toISOString()
  const order: Order = {
    id: orderId, number: nextNumber(d, r.id), restaurant_id: r.id, type: draft.type, table_id: table?.id ?? null,
    customer_name: name || 'Mehmon', customer_phone: phone || null,
    delivery_address: draft.type === 'delivery' ? address : null, delivery_instructions: draft.type === 'delivery' ? clean(draft.instructions, 200) || null : null,
    notes: clean(draft.notes, 300) || null, status: 'new', subtotal, delivery_fee: fee, discount, promotion_id: promo?.promotion.id ?? null, total: subtotal - discount + fee, cancel_reason: null,
    created_by: draft.createdBy, created_at: at, updated_at: at, status_history: [{ status: 'new', at, by: draft.createdBy }],
  }
  return { order, items }
}

/** Pure: adds the order + items (and optional tracking hash) and marks the table occupied. ONE setDb call applies it atomically. */
export function withNewOrder(d: DemoDb, order: Order, items: OrderItem[], trackingHash?: string): DemoDb {
  return {
    ...d,
    orders: [order, ...d.orders],
    order_items: [...items, ...d.order_items],
    order_tracking: trackingHash ? [...d.order_tracking, { order_id: order.id, token_hash: trackingHash }] : d.order_tracking,
    tables: order.table_id ? d.tables.map((t) => (t.id === order.table_id ? { ...t, status: 'occupied' as const } : t)) : d.tables,
  }
}

export const activeOrdersOnTable = (d: Pick<DemoDb, 'orders'>, tableId: string, exceptId?: string) =>
  d.orders.filter((o) => o.table_id === tableId && o.id !== exceptId && isActiveStatus(o.status))

export async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}
