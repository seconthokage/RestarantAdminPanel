import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { SEED, type DemoDb } from './seed'

interface DemoState {
  db: DemoDb
  setDb: (fn: (db: DemoDb) => DemoDb) => void
  reset: () => void
}

const fresh = (): DemoDb => structuredClone(SEED)

/** Gives products and restaurants that have no picture the shipped photo of the same dish name / restaurant slug. */
export function withPhotos(db: DemoDb): DemoDb {
  const dish = new Map(SEED.products.map((p) => [p.name, p.image_url]))
  const cover = new Map(SEED.restaurants.map((r) => [r.slug, r.cover_image_url]))
  return {
    ...db,
    products: db.products.map((p) => (p.image_url ? p : { ...p, image_url: dish.get(p.name) ?? null })),
    restaurants: db.restaurants.map((r) => (r.cover_image_url ? r : { ...r, cover_image_url: cover.get(r.slug) ?? null })),
  }
}

export const useDemoStore = create<DemoState>()(
  persist(
    (set) => ({
      db: fresh(),
      setDb: (fn) => set((s) => ({ db: fn(s.db) })),
      reset: () => set({ db: fresh() }),
    }),
    {
      name: 'nexora-demo-db', version: 6, partialize: (s) => ({ db: s.db }),
      // v4 -> v5 adds promotions and order.discount/promotion_id; v5 -> v6 fills the shipped food photos. Both keep the user's data. Anything older is reset.
      migrate: (persisted, version) => {
        let db = (persisted as { db?: DemoDb } | undefined)?.db
        if ((version !== 4 && version !== 5) || !db) return { db: fresh() }
        if (version === 4) db = { ...db, promotions: SEED.promotions, orders: db.orders.map((o) => ({ ...o, discount: o.discount ?? 0, promotion_id: o.promotion_id ?? null })) }
        return { db: withPhotos(db) }
      },
    },
  ),
)
