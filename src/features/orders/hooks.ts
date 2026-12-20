import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useMyRestaurant, useRestaurantId, useRestMutation } from '@/features/restaurant/hooks'
import { playOrderBeep, subscribeRealtime } from '@/lib/realtime'
import { ordersApi } from '@/services'
import type { OrderListParams, StaffOrderInput, TableInput } from '@/services/types'
import type { OrderStatus, TableStatus } from '@/types/db'

const k = (rid: string, ...rest: (string | number | object)[]) => ['rest', rid, ...rest] as const

export function useOrders(p: OrderListParams, enabled = true) {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'orders', 'list', p), queryFn: () => ordersApi.listOrders(rid, p), enabled: !!rid && enabled, retry: false, placeholderData: keepPreviousData })
}
export function useOrderCounts(enabled = true) {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'orders', 'counts'), queryFn: () => ordersApi.getOrderCounts(rid), enabled: !!rid && enabled, retry: false })
}
export function useOrder(id: string | null) {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'orders', 'one', id ?? ''), queryFn: () => ordersApi.getOrder(rid, id!), enabled: !!rid && !!id, retry: false })
}
export function useKitchenOrders() {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'orders', 'kitchen'), queryFn: () => ordersApi.listKitchenOrders(rid), enabled: !!rid, retry: false })
}
export function useTables(enabled = true) {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'tables'), queryFn: () => ordersApi.listTables(rid), enabled: !!rid && enabled, retry: false })
}

export const useUpdateOrderStatus = () =>
  useRestMutation((rid, v: { id: string; next: OrderStatus; reason?: string }) => ordersApi.updateOrderStatus(rid, v.id, v.next, v.reason))
export const useCreateStaffOrder = () => useRestMutation((rid, v: StaffOrderInput) => ordersApi.createStaffOrder(rid, v), 'o.orders.created')
export const useCreateTable = () => useRestMutation((rid, v: TableInput) => ordersApi.createTable(rid, v), 'o.tables.created')
export const useUpdateTable = () =>
  useRestMutation((rid, v: { id: string; patch: Partial<TableInput> & { is_active?: boolean } }) => ordersApi.updateTable(rid, v.id, v.patch), 'o.tables.updated')
export const useDeleteTable = () => useRestMutation((rid, id: string) => ordersApi.deleteTable(rid, id), 'o.tables.deleted')
export const useSetTableStatus = () => useRestMutation((rid, v: { id: string; status: TableStatus }) => ordersApi.setTableStatus(rid, v.id, v.status))

/** Re-renders every `ms` (kitchen timers). */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** Number of NEW orders for the sidebar badge (live). */
export function useNewOrdersBadge(enabled: boolean) {
  return useOrderCounts(enabled).data?.new ?? 0
}

/**
 * Keeps this restaurant's order/table queries fresh when someone else (staff or a guest) changes them.
 * Tenant filter: events of other restaurants are ignored. Unsubscribes on unmount.
 */
export function useRealtimeOrders(restaurantId: string, enabled = true) {
  const qc = useQueryClient()
  const sound = useMyRestaurant().data?.notifications.order_sound ?? false
  const soundRef = useRef(sound)
  soundRef.current = sound
  useEffect(() => {
    if (!restaurantId || !enabled) return
    const refresh = (what: 'orders' | 'tables') => {
      void qc.invalidateQueries({ queryKey: ['rest', restaurantId, what] })
      if (what === 'orders') void qc.invalidateQueries({ queryKey: ['rest', restaurantId, 'dashboard'] })
    }
    const off = subscribeRealtime(restaurantId, (e, remote) => {
      refresh(e.type)
      if (e.type === 'orders') refresh('tables')
      if (remote && e.created && soundRef.current) playOrderBeep()
    })
    return off
  }, [qc, restaurantId, enabled])
}
