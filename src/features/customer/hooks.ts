import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { usePublicBranding } from '@/features/branding/hooks'
import { useT } from '@/hooks/useT'
import { subscribeOrder } from '@/lib/realtime'
import { publicApi } from '@/services'
import { RuleError } from '@/services/errors'
import type { PublicRestaurantFilters } from '@/services/types'
import { cartCount, priceLines, useCartStore } from '@/stores/cart'
import type { MyOrder } from '@/stores/my-orders'

const MINUTE = 60_000
const noRuleRetry = (n: number, e: unknown) => !(e instanceof RuleError) && n < 1

export const useRestaurantList = (filters: PublicRestaurantFilters) =>
  useQuery({ queryKey: ['public', 'restaurants', filters], queryFn: () => publicApi.listRestaurants(filters), placeholderData: keepPreviousData, refetchInterval: MINUTE })

export const useHome = () => useQuery({ queryKey: ['public', 'home'], queryFn: () => publicApi.getHome(), refetchInterval: MINUTE })

/** Fresh menu of one restaurant. Cart prices and availability are always derived from this. */
export const useMenu = (slug: string | null | undefined) =>
  useQuery({ queryKey: ['public', 'menu', slug], queryFn: () => publicApi.getRestaurantBySlug(slug!), enabled: !!slug, retry: noRuleRetry, staleTime: 15_000, refetchInterval: MINUTE })

export const useResolvedTable = (slug: string, tableId: string | null) =>
  useQuery({ queryKey: ['public', 'table', slug, tableId], queryFn: () => publicApi.resolveTable(slug, tableId!), enabled: !!tableId, retry: false, staleTime: 5 * MINUTE })

/** Cart + fresh menu: priced lines, subtotal, availability. */
export function useCartPricing() {
  const slug = useCartStore((s) => s.slug)
  const lines = useCartStore((s) => s.lines)
  const menu = useMenu(slug)
  const priced = priceLines(lines, menu.data?.products ?? [])
  return { slug, lines, menu, restaurant: menu.data?.restaurant, promotions: menu.data?.promotions ?? [], ready: !!menu.data, count: cartCount(lines), ...priced }
}

export function useDocTitle(title: string) {
  const { name } = usePublicBranding()
  useEffect(() => { document.title = title ? `${title} · ${name}` : name }, [title, name])
}

/** Adds a dish; shows the 30-line limit message. Restaurant conflicts are handled by CartConflictDialog (store.pending). */
export function useAddToCart(slug: string, restaurantName: string) {
  const { t } = useT()
  const add = useCartStore((s) => s.add)
  return (productId: string) => {
    if (add(slug, restaurantName, productId) === 'limit') toast.error(t('c.rest.limitLines'))
  }
}

/** Tracks one of this device's orders; refreshes live through the realtime module and unsubscribes on unmount. */
export function useTrackedOrder(order: MyOrder | undefined) {
  const qc = useQueryClient()
  const rid = useMenu(order?.slug).data?.restaurant.id
  const orderId = order?.orderId
  const query = useQuery({
    queryKey: ['public', 'track', orderId], queryFn: () => publicApi.trackOrder(order!.orderId, order!.token), enabled: !!order,
    retry: (n, e) => !(e instanceof RuleError) && n < 1, refetchInterval: 20_000,
  })
  useEffect(() => {
    if (!orderId) return
    return subscribeOrder(orderId, rid, () => void qc.invalidateQueries({ queryKey: ['public', 'track', orderId] }))
  }, [qc, rid, orderId])
  return query
}
