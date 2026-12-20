// Demo seed for tables + orders. Full orders (with items and status history) exist for the last 30 days only; older days are
// kept as compact aggregated DayStat tuples (used by charts / analytics). Everything is generated relative to `now`, so there are
// always live orders (new/accepted/preparing/ready) whatever time of day the demo is opened.
import type { Customer, DayStat, Order, OrderItem, OrderStatus, OrderStatusEntry, OrderType, Product, Restaurant, RestaurantTable, TableStatus } from '@/types/db'
import { mulberry32 } from './rng'

const DAY = 86_400_000
const MIN = 60_000
export const FULL_DETAIL_DAYS = 30
const STREETS = ['Navoiy', 'Amir Temur', 'Mustaqillik', 'Bobur', 'Shota Rustaveli']

export const emptyDay = (): DayStat => [0, 0, 0, 0, 0, 0, 0, 0, 0]

/** Adds one order to a DayStat (cancelled orders are not counted). */
export function addToDay(s: DayStat, type: OrderType, status: OrderStatus, total: number) {
  if (status === 'cancelled') return
  const d = type === 'dine_in'
  s[0]++
  s[d ? 3 : 4]++
  if (status === 'completed') {
    s[1]++
    s[2] += total
    s[d ? 5 : 6]++
    s[d ? 7 : 8] += total
  }
}

export interface OrderingSeed {
  tables: RestaurantTable[]
  orders: Order[]
  order_items: OrderItem[]
  daily_stats: Record<string, Record<string, DayStat>>
}

type R = Pick<Restaurant, 'id' | 'status' | 'created_at' | 'delivery'>

export function generateOrdering(restaurants: R[], products: Product[], customers: Customer[], now = Date.now()): OrderingSeed {
  const rnd = mulberry32(777)
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]
  const iso = (ms: number) => new Date(ms).toISOString()
  const hex = () => Math.floor(rnd() * 16).toString(16)
  const uuid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, hex)

  const tables: RestaurantTable[] = []
  const orders: Order[] = []
  const order_items: OrderItem[] = []
  const daily_stats: Record<string, Record<string, DayStat>> = {}
  let on = 0
  let inn = 0

  const live = ['new', 'new', 'new', 'accepted', 'accepted', 'preparing', 'preparing', 'preparing', 'ready', 'ready'] as const
  const todayEnd = now

  restaurants.forEach((r, ri) => {
    if (r.status === 'rejected' || r.status === 'pending') return
    const mine = products.filter((p) => p.restaurant_id === r.id)
    const crowd = customers.filter((c) => c.restaurant_id === r.id)
    const full = mine.length > 0
    const demo = ri === 0
    const rt: RestaurantTable[] = full
      ? Array.from({ length: int(6, 14) }, (_, i) => ({
        id: uuid(), restaurant_id: r.id, name: `Stol ${i + 1}`, capacity: pick([2, 2, 4, 4, 4, 6, 8]), status: 'available' as TableStatus,
        is_active: true, created_at: r.created_at,
      }))
      : []
    tables.push(...rt)
    const freeTables = [...rt]
    const stats = (daily_stats[r.id] ??= {})
    const created = new Date(r.created_at).getTime()
    const mkOrder = (at: number, status: OrderStatus, type: OrderType, history: OrderStatusEntry[]) => {
      const lines = int(1, 5)
      const chosen = new Set<Product>()
      for (let k = 0; k < lines; k++) chosen.add(rnd() < 0.5 ? (mine.filter((p) => p.is_popular)[0] ?? pick(mine)) : pick(mine))
      const id = `ord-${on++}`
      let subtotal = 0
      for (const p of chosen) {
        const quantity = int(1, 3)
        subtotal += p.price * quantity
        order_items.push({ id: `itm-${inn++}`, order_id: id, restaurant_id: r.id, product_id: p.id, name_snapshot: p.name, unit_price: p.price, quantity, notes: rnd() < 0.06 ? 'Achchiq boʻlmasin' : null })
      }
      const delivery = type === 'delivery'
      const fee = delivery ? r.delivery.fee : 0
      const person = crowd.length && (delivery || rnd() < 0.35) ? pick(crowd) : null
      const table = delivery ? null : freeTables.length && status !== 'completed' && status !== 'cancelled' ? freeTables.splice(Math.floor(rnd() * freeTables.length), 1)[0] : pick(rt)
      const o: Order = {
        id, number: 0, restaurant_id: r.id, type, table_id: table?.id ?? null,
        customer_name: person?.name ?? 'Mehmon', customer_phone: person?.phone ?? null,
        delivery_address: delivery ? `${pick(STREETS)} koʻchasi ${int(1, 90)}` : null, delivery_instructions: null,
        notes: rnd() < 0.08 ? 'Tezroq boʻlsa yaxshi' : null,
        status, subtotal, delivery_fee: fee, discount: 0, promotion_id: null, total: subtotal + fee, cancel_reason: status === 'cancelled' ? 'Mijoz bekor qildi' : null,
        created_by: null, created_at: iso(at), updated_at: history[history.length - 1].at, status_history: history,
      }
      if (table && !freeTables.includes(table) && status !== 'completed' && status !== 'cancelled') table.status = 'occupied'
      orders.push(o)
      return o
    }
    const chain = (type: OrderType): OrderStatus[] => (type === 'dine_in' ? ['new', 'accepted', 'preparing', 'ready', 'served', 'completed'] : ['new', 'accepted', 'preparing', 'ready', 'completed'])
    const histOf = (at: number, upto: OrderStatus, type: OrderType, span: number): OrderStatusEntry[] => {
      const steps = chain(type)
      const n = steps.indexOf(upto)
      return steps.slice(0, n + 1).map((status, i) => ({ status, at: iso(at + Math.round((span * i) / Math.max(1, steps.length - 1))), by: null }))
    }

    for (let d = 365; d >= 0; d--) {
      const dayTs = now - d * DAY
      if (dayTs < created) continue
      const growth = 0.5 + ((365 - d) / 365) * 1.1
      const recent = d <= FULL_DETAIL_DAYS
      if (recent && full) {
        const count = demo ? int(8, 14) : d === 0 ? Math.floor(rnd() * 2.2) : Math.floor(rnd() * 1.6 + 0.2)
        for (let k = 0; k < count; k++) {
          const type: OrderType = r.delivery.enabled && rnd() > 0.7 ? 'delivery' : 'dine_in'
          const at = d === 0 ? now - 50 * MIN - Math.floor(rnd() * 9 * 60) * MIN : dayTs - Math.floor(rnd() * 10 * 60) * MIN
          const status: OrderStatus = rnd() < 0.06 ? 'cancelled' : 'completed'
          const span = int(25, 55) * MIN
          const hist = status === 'cancelled'
            ? [{ status: 'new' as const, at: iso(at), by: null }, { status: 'cancelled' as const, at: iso(at + 5 * MIN), by: null }]
            : histOf(at, 'completed', type, span)
          mkOrder(at, status, type, hist)
        }
      } else {
        const count = Math.floor((rnd() * 2 * growth + 0.3) * (demo ? 6 : 1))
        for (let k = 0; k < count; k++) {
          const type: OrderType = rnd() < 0.7 ? 'dine_in' : 'delivery'
          const status: OrderStatus = rnd() < 0.06 ? 'cancelled' : 'completed'
          const total = Math.round((40000 + rnd() * 260000) / 1000) * 1000
          addToDay((stats[iso(dayTs - Math.floor(rnd() * 8) * 3_600_000).slice(0, 10)] ??= emptyDay()), type, status, total)
        }
      }
    }

    if (full) {
      const picks = demo ? [...live] : Array.from({ length: int(1, 3) }, () => pick(live))
      for (const status of picks) {
        const type: OrderType = r.delivery.enabled && rnd() > 0.7 ? 'delivery' : 'dine_in'
        const age = status === 'new' ? int(1, 8) : status === 'accepted' ? int(5, 14) : status === 'preparing' ? int(9, 32) : int(14, 36)
        const at = todayEnd - age * MIN
        mkOrder(at, status, type, histOf(at, status, type, age * MIN * 0.8))
      }
    }
    // Some tables are reserved / being cleaned so the tables page shows every state.
    const spare = rt.filter((t) => t.status === 'available')
    if (spare[0]) spare[0].status = 'reserved'
    if (spare[1]) spare[1].status = 'cleaning'
  })

  // Per-restaurant sequence numbers by creation time; customer stats.
  const byId = new Map(customers.map((c) => [`${c.restaurant_id}|${c.phone}`, c]))
  const seq = new Map<string, number>()
  orders.sort((a, b) => a.created_at.localeCompare(b.created_at))
  for (const o of orders) {
    o.number = (seq.get(o.restaurant_id) ?? 0) + 1
    seq.set(o.restaurant_id, o.number)
    const c = o.customer_phone ? byId.get(`${o.restaurant_id}|${o.customer_phone}`) : undefined
    if (c && o.status === 'completed') {
      c.orders_count++
      c.total_spent += o.total
      if (!c.last_order_at || o.created_at > c.last_order_at) c.last_order_at = o.created_at
    }
  }
  return { tables, orders, order_items, daily_stats }
}
