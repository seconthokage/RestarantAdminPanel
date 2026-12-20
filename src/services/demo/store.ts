import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { SEED, type DemoDb } from './seed'

interface DemoState {
  db: DemoDb
  setDb: (fn: (db: DemoDb) => DemoDb) => void
  reset: () => void
}

const fresh = (): DemoDb => structuredClone(SEED)

export const useDemoStore = create<DemoState>()(
  persist(
    (set) => ({
      db: fresh(),
      setDb: (fn) => set((s) => ({ db: fn(s.db) })),
      reset: () => set({ db: fresh() }),
    }),
    {
      name: 'nexora-demo-db', version: 5, partialize: (s) => ({ db: s.db }),
      // v4 -> v5 only adds promotions and order.discount/promotion_id: keep the user's data. Anything older is reset.
      migrate: (persisted, version) => {
        const old = (persisted as { db?: DemoDb } | undefined)?.db
        if (version !== 4 || !old) return { db: fresh() }
        return { db: { ...old, promotions: SEED.promotions, orders: old.orders.map((o) => ({ ...o, discount: o.discount ?? 0, promotion_id: o.promotion_id ?? null })) } }
      },
    },
  ),
)
