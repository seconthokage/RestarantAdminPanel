import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { OrderType, Product } from '@/types/db'

export const MAX_QTY = 50
export const MAX_LINES = 30

export interface CartLine { productId: string; quantity: number; notes: string }
export interface PendingAdd { slug: string; restaurantName: string; productId: string }
export type AddResult = 'ok' | 'conflict' | 'limit'

interface CartState {
  slug: string | null
  restaurantName: string
  tableId: string | null
  tableName: string | null
  /** Chosen on the cart/checkout pages: the delivery fee is only shown for 'delivery'. */
  type: OrderType | null
  lines: CartLine[]
  /** Set when adding from another restaurant: the UI asks, then calls confirmPending / clearPending. Not persisted. */
  pending: PendingAdd | null
  add: (slug: string, restaurantName: string, productId: string, quantity?: number) => AddResult
  confirmPending: () => void
  clearPending: () => void
  setQuantity: (productId: string, quantity: number) => void
  setNotes: (productId: string, notes: string) => void
  remove: (productId: string) => void
  setType: (type: OrderType | null) => void
  /** Binds a table from a QR scan. Ignored while the cart holds dishes of another restaurant. */
  setTable: (slug: string, restaurantName: string, tableId: string, tableName: string) => void
  clearTable: () => void
  clear: () => void
}

const clampQty = (n: number) => Math.min(MAX_QTY, Math.max(1, Math.floor(n) || 1))
const empty = { slug: null, restaurantName: '', tableId: null, tableName: null, type: null, lines: [] as CartLine[] }

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      ...empty,
      pending: null,
      add: (slug, restaurantName, productId, quantity = 1) => {
        const s = get()
        if (s.slug && s.slug !== slug && s.lines.length > 0) {
          set({ pending: { slug, restaurantName, productId } })
          return 'conflict'
        }
        const base = s.slug === slug ? s : { ...empty, lines: [] as CartLine[] }
        const existing = base.lines.find((l) => l.productId === productId)
        if (!existing && base.lines.length >= MAX_LINES) return 'limit'
        const lines = existing
          ? base.lines.map((l) => (l.productId === productId ? { ...l, quantity: clampQty(l.quantity + quantity) } : l))
          : [...base.lines, { productId, quantity: clampQty(quantity), notes: '' }]
        set(s.slug === slug ? { lines, restaurantName } : { ...empty, slug, restaurantName, lines })
        return 'ok'
      },
      confirmPending: () => {
        const p = get().pending
        if (!p) return
        set({ ...empty, slug: p.slug, restaurantName: p.restaurantName, lines: [{ productId: p.productId, quantity: 1, notes: '' }], pending: null })
      },
      clearPending: () => set({ pending: null }),
      setQuantity: (productId, quantity) =>
        set((s) => {
          const lines = quantity < 1 ? s.lines.filter((l) => l.productId !== productId) : s.lines.map((l) => (l.productId === productId ? { ...l, quantity: clampQty(quantity) } : l))
          return lines.length ? { lines } : { lines, type: null }
        }),
      setNotes: (productId, notes) => set((s) => ({ lines: s.lines.map((l) => (l.productId === productId ? { ...l, notes: notes.slice(0, 120) } : l)) })),
      remove: (productId) => set((s) => ({ lines: s.lines.filter((l) => l.productId !== productId) })),
      setType: (type) => set({ type }),
      setTable: (slug, restaurantName, tableId, tableName) =>
        set((s) => {
          if (s.slug && s.slug !== slug && s.lines.length > 0) return s
          return s.slug === slug ? { tableId, tableName, restaurantName } : { ...empty, slug, restaurantName, tableId, tableName }
        }),
      clearTable: () => set({ tableId: null, tableName: null }),
      clear: () => set({ ...empty, pending: null }),
    }),
    {
      name: 'nexora-cart',
      version: 1,
      partialize: ({ slug, restaurantName, tableId, tableName, type, lines }) => ({ slug, restaurantName, tableId, tableName, type, lines }),
    },
  ),
)

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0)

/** The order type the cart and checkout both price with: the guest's choice while it is possible, else the table, else delivery. */
export function resolveOrderType(chosen: OrderType | null, hasTable: boolean, canDeliver: boolean): OrderType {
  if (chosen === 'dine_in' && hasTable) return 'dine_in'
  if (chosen === 'delivery' && canDeliver) return 'delivery'
  return hasTable ? 'dine_in' : 'delivery'
}

export interface PricedLine { line: CartLine; product: Product | null; lineTotal: number }

/** Names and prices always come from the freshly fetched menu. A line whose product is missing from the menu is unavailable. */
export function priceLines(lines: CartLine[], products: Product[]) {
  const byId = new Map(products.map((p) => [p.id, p]))
  const items: PricedLine[] = lines.map((line) => {
    const product = byId.get(line.productId) ?? null
    return { line, product, lineTotal: product ? product.price * line.quantity : 0 }
  })
  return { items, subtotal: items.reduce((n, i) => n + i.lineTotal, 0), hasUnavailable: items.some((i) => !i.product) }
}
