import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface MyOrder { orderId: string; token: string; slug: string; number: number; createdAt: string }

interface MyOrdersState {
  orders: MyOrder[]
  add: (o: MyOrder) => void
  clear: () => void
}

/** Orders placed from this device. The tracking token lives only here (never in a URL). */
export const useMyOrders = create<MyOrdersState>()(
  persist(
    (set) => ({
      orders: [],
      add: (o) => set((s) => ({ orders: [o, ...s.orders.filter((x) => x.orderId !== o.orderId)].slice(0, 50) })),
      clear: () => set({ orders: [] }),
    }),
    { name: 'nexora-my-orders', version: 1 },
  ),
)
