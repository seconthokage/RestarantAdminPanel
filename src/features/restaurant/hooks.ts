import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useMyPermissions } from '@/features/administrators/hooks'
import type { RestaurantPermission } from '@/features/administrators/permissions'
import { useT } from '@/hooks/useT'
import type { TKey } from '@/lib/i18n'
import { toastError } from '@/lib/errors'
import { restaurantApi } from '@/services'
import type { CategoryInput, ProductInput, ProductPatch, PromotionInput, ReportRange, RestaurantPatch } from '@/services/types'
import { useSession } from '@/stores/session'

/** Current restaurant = session.restaurantId. It is only a selector: the service verifies membership on every call. */
export const useRestaurantId = () => useSession((s) => s.restaurantId) ?? ''

export function useRestaurantPerms() {
  const rid = useRestaurantId()
  const q = useMyPermissions()
  const perms = q.data?.memberships.find((m) => m.restaurantId === rid)?.perms ?? []
  return {
    isLoading: q.isLoading,
    can: (p: RestaurantPermission) => perms.includes(p),
    canAny: (ps: readonly RestaurantPermission[]) => ps.some((p) => perms.includes(p)),
  }
}

const k = (rid: string, ...rest: string[]) => ['rest', rid, ...rest] as const

export function useMyRestaurant() {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'profile'), queryFn: () => restaurantApi.getRestaurant(rid), enabled: !!rid, retry: false })
}
export function useCategories() {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'categories'), queryFn: () => restaurantApi.listCategories(rid), enabled: !!rid, retry: false })
}
export function useProducts() {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'products'), queryFn: () => restaurantApi.listProducts(rid), enabled: !!rid, retry: false })
}
export function useDashboard() {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'dashboard'), queryFn: () => restaurantApi.getDashboard(rid), enabled: !!rid, retry: false })
}
export function useReport(range: ReportRange) {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'report', range), queryFn: () => restaurantApi.getReport(rid, range), enabled: !!rid, retry: false })
}
export function useCustomers() {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'customers'), queryFn: () => restaurantApi.listCustomers(rid), enabled: !!rid, retry: false })
}
export function useCustomer(id: string | null) {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'customer', id ?? ''), queryFn: () => restaurantApi.getCustomer(rid, id!), enabled: !!rid && !!id, retry: false })
}
export function usePromotions() {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'promotions'), queryFn: () => restaurantApi.listPromotions(rid), enabled: !!rid, retry: false })
}
export function useStaff() {
  const rid = useRestaurantId()
  return useQuery({ queryKey: k(rid, 'staff'), queryFn: () => restaurantApi.listStaff(rid), enabled: !!rid, retry: false })
}

/** Runs a restaurant-scoped mutation; refreshes this restaurant's cached data, the global lists and the activity log. */
export function useRestMutation<V, R = unknown>(fn: (rid: string, v: V) => Promise<R>, success?: TKey) {
  const { t } = useT()
  const rid = useRestaurantId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: V) => fn(rid, v),
    onSuccess: () => {
      if (success) toast.success(t(success))
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['rest', rid] }),
        qc.invalidateQueries({ queryKey: ['restaurants'] }),
        qc.invalidateQueries({ queryKey: ['activity'] }),
        qc.invalidateQueries({ queryKey: ['me'] }),
      ])
    },
    onError: (e) => toastError(t, e),
  })
}

export const useUpdateRestaurant = () => useRestMutation((rid, patch: RestaurantPatch) => restaurantApi.updateRestaurant(rid, patch), 'r.settings.saved')
export const useCreateCategory = () => useRestMutation((rid, v: CategoryInput) => restaurantApi.createCategory(rid, v), 'r.cats.created')
export const useUpdateCategory = (quiet = false) =>
  useRestMutation((rid, v: { id: string; patch: Partial<CategoryInput> }) => restaurantApi.updateCategory(rid, v.id, v.patch), quiet ? undefined : 'r.cats.updated')
export const useDeleteCategory = () =>
  useRestMutation((rid, v: { id: string; moveTo?: string }) => restaurantApi.deleteCategory(rid, v.id, v.moveTo), 'r.cats.deleted')
export const useMoveCategory = () =>
  useRestMutation((rid, v: { id: string; direction: 'up' | 'down' }) => restaurantApi.moveCategory(rid, v.id, v.direction))
export const useCreateProduct = () => useRestMutation((rid, v: ProductInput) => restaurantApi.createProduct(rid, v), 'r.menu.created')
export const useUpdateProduct = (quiet = false) =>
  useRestMutation((rid, v: { id: string; patch: ProductPatch }) => restaurantApi.updateProduct(rid, v.id, v.patch), quiet ? undefined : 'r.menu.updated')
export const useDeleteProduct = () => useRestMutation((rid, id: string) => restaurantApi.deleteProduct(rid, id), 'r.menu.deleted')
export const useCreatePromotion = () => useRestMutation((rid, v: PromotionInput) => restaurantApi.createPromotion(rid, v), 'r.promo.created')
export const useUpdatePromotion = (quiet = false) =>
  useRestMutation((rid, v: { id: string; patch: Partial<PromotionInput> }) => restaurantApi.updatePromotion(rid, v.id, v.patch), quiet ? undefined : 'r.promo.updated')
export const useDeletePromotion = () => useRestMutation((rid, id: string) => restaurantApi.deletePromotion(rid, id), 'r.promo.deleted')

/** Uploads changed images (undefined = unchanged, null = remove, data URL = new) and then saves the branding fields. */
export const useSaveBranding = () =>
  useRestMutation(async (rid, v: { logo?: string | null; cover?: string | null; primary_color?: string; secondary_color?: string }) => {
    const patch: RestaurantPatch = {}
    if (v.primary_color !== undefined) patch.primary_color = v.primary_color
    if (v.secondary_color !== undefined) patch.secondary_color = v.secondary_color
    if (v.logo !== undefined) patch.logo_url = v.logo === null ? null : await restaurantApi.uploadImage(rid, `restaurants/${rid}/logo.webp`, v.logo)
    if (v.cover !== undefined) patch.cover_image_url = v.cover === null ? null : await restaurantApi.uploadImage(rid, `restaurants/${rid}/cover.webp`, v.cover)
    return restaurantApi.updateRestaurant(rid, patch)
  }, 'r.settings.saved')
