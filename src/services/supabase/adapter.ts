// Supabase implementation of the service contracts. Deliberately thin: every rule lives in the database functions (supabase/migrations), which
// resolve the caller from the JWT. This file only names the function, maps errors, and converts stored image paths <-> public URLs.
import { isValidImageDataUrl } from '@/lib/image'
import { acceptSchema } from '@/features/administrators/schemas'
import type { Restaurant } from '@/types/db'
import { ForbiddenError, InvitationInvalid, RuleError, type InvitationInvalidReason } from '../errors'
import type { InvitationListItem, InvitationView, InviteResult, MyPermissions, OrdersApi, PlatformApi, PublicApi, RestaurantApi } from '../types'

export interface BackendError { code?: string; message: string; details?: string | null }
/** The few things the adapter needs from supabase-js, so tests can run it against a real in-process Postgres. */
export interface Backend {
  rpc(fn: string, p: Record<string, unknown>): Promise<{ data: unknown; error: BackendError | null }>
  upload(path: string, dataUrl: string): Promise<{ error: BackendError | null }>
  remove(path: string): Promise<{ error: BackendError | null }>
  /** Public URL prefix of the media bucket, ending with "/". */
  mediaBase: string
  origin: string
  /** Signs in (or signs up) the invited person. 'confirm' = they must confirm the email first. */
  authenticateInvitee(p: { email: string; password: string; fullName: string; token: string }): Promise<'ready' | 'confirm'>
}

const INVALID = new Set(['23514', '23502', '23503', '22P02', '22003', '22007', '22008', '22023'])
export function toServiceError(e: BackendError): Error {
  const m = /^(forbidden|rule|invitation):(.+)$/.exec(e.message)
  if (m?.[1] === 'forbidden') return new ForbiddenError(m[2])
  if (m?.[1] === 'rule') return new RuleError(m[2])
  if (m?.[1] === 'invitation') return new InvitationInvalid(m[2] as InvitationInvalidReason)
  if (e.code === '42501') return new ForbiddenError()
  if (e.code === '23505') return new RuleError(/restaurants_slug_key/.test(e.message) ? 'slug_taken' : 'duplicate_name')
  if (e.code && INVALID.has(e.code)) return new RuleError('invalid_input')
  return new Error(e.message)
}

const IMAGE_KEYS = new Set(['logo_url', 'cover_image_url', 'image_url', 'platform_logo_url'])
/** Deep-maps image fields. Only strings under the known keys are touched. */
function mapImages<T>(v: T, fn: (s: string) => string): T {
  if (Array.isArray(v)) return v.map((x) => mapImages(x, fn)) as T
  if (v === null || typeof v !== 'object') return v
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, IMAGE_KEYS.has(k) && typeof x === 'string' ? fn(x) : mapImages(x, fn)])) as T
}

export function createApis(b: Backend): { api: PlatformApi; restaurantApi: RestaurantApi; ordersApi: OrdersApi; publicApi: PublicApi } {
  const toUrl = (s: string) => (/^(restaurants|platform)\//.test(s) ? b.mediaBase + s : s)
  const toPath = (s: string) => (s.startsWith(b.mediaBase) ? s.slice(b.mediaBase.length) : s)
  async function call<T>(fn: string, p: object = {}): Promise<T> {
    const { data, error } = await b.rpc(fn, mapImages(p, toPath) as Record<string, unknown>)
    if (error) throw toServiceError(error)
    return mapImages(data, toUrl) as T
  }
  const check = ({ error }: { error: BackendError | null }) => { if (error) throw new ForbiddenError('storage') }
  async function upload(path: string, dataUrl: string) {
    if (!isValidImageDataUrl(dataUrl)) throw new RuleError('invalid_image')
    check(await b.upload(path, dataUrl))
    return `${b.mediaBase}${path}?v=${Date.now()}` // new version = the CDN serves the new file at once
  }
  const invited = (r: { invitation: InvitationListItem; token: string }): InviteResult => ({ invitation: r.invitation, inviteUrl: `${b.origin}/invite?token=${r.token}` })

  const api: PlatformApi = {
    getOverview: () => call('platform_overview'),
    listRestaurants: (p) => call('platform_restaurants', p),
    getRestaurant: (id) => call('platform_restaurant', { id }),
    suspendRestaurant: (id, reason) => call('platform_restaurant_status', { id, reason, status: 'suspended' }),
    reactivateRestaurant: (id) => call('platform_restaurant_status', { id, status: 'active' }),
    submitApplication: (input) => call('public_apply', { input }),
    listApplications: (p) => call('platform_applications', p),
    getApplicationCounts: () => call('platform_application_counts'),
    approveApplication: async (id) => {
      const r = await call<{ restaurant: Restaurant; invitation: InvitationListItem; token: string }>('platform_application_approve', { id })
      return { restaurant: r.restaurant, ...invited(r) }
    },
    rejectApplication: (id, reason) => call('platform_application_reject', { id, reason }),
    listPlans: () => call('platform_plans'),
    savePlan: (plan) => call('platform_plan_save', { plan }),
    createPlan: (plan) => call('platform_plan_save', { plan }),
    listSubscriptions: (p) => call('platform_subscriptions', p),
    getRevenueSeries: (range) => call('platform_revenue_series', { range }),
    getRevenueSummary: (range) => call('platform_revenue_summary', { range }),
    getGmvSeries: (range) => call('platform_gmv_series', { range }),
    getPlatformAnalytics: (range) => call('platform_analytics', { range }),
    listActivity: (p) => call('platform_activity', p),
    listNotifications: () => call('platform_notifications'),
    markNotificationRead: (id) => call('platform_notifications_read', { id }),
    markAllNotificationsRead: () => call('platform_notifications_read'),
    listUsers: (p) => call('platform_users', p),
    listAdmins: (p) => call('admins_list', p),
    inviteAdministrator: async (input) => invited(await call('invite_create', { input })),
    listInvitations: (p) => call('invites_list', p),
    revokeInvitation: async (id) => { await call('invite_change', { id, action: 'revoke' }) },
    resendInvitation: async (id) => invited(await call('invite_change', { id, action: 'resend' })),
    getInvitationByToken: (token) => call<InvitationView>('public_invite', { token }),
    async acceptInvitation(input) {
      const v = acceptSchema((c) => c).safeParse(input)
      if (!v.success) throw new RuleError('invalid_input')
      const { email } = await call<InvitationView>('public_invite', { token: v.data.token })
      if ((await b.authenticateInvitee({ ...v.data, email })) === 'confirm') return 'confirm_email'
      await call('invite_accept', { token: v.data.token, fullName: v.data.fullName })
      return 'accepted'
    },
    suspendAdministrator: (userId, reason) => call('admin_set_status', { userId, reason, action: 'suspend' }),
    reactivateAdministrator: (userId) => call('admin_set_status', { userId, action: 'reactivate' }),
    updateAdministratorPermissions: (userId, restaurantId, permissions) => call('admin_set_permissions', { userId, restaurantId, permissions }),
    removeRestaurantMembership: (memberId) => call('admin_remove_member', { memberId }),
    listAdminActivity: (userId, page) => call('platform_activity', { userId, page, pageSize: 8 }),
    getMyPermissions: () => call<MyPermissions>('my_permissions'),
    listInvitableRestaurants: (p) => call('invitable_restaurants', p),
    getPublicBranding: () => call('public_branding'),
    uploadPlatformImage: upload,
    async deletePlatformImage(path) {
      check(await b.remove(path))
      await call('platform_settings_save', { patch: { platform_logo_url: null } })
    },
    getSettings: () => call('platform_settings_get'),
    updateSettings: (patch) => call('platform_settings_save', { patch }),
    resetDemoData: () => Promise.reject(new ForbiddenError('demo_only')),
  }

  const restaurantApi: RestaurantApi = {
    getRestaurant: (restaurantId) => call('rest_get', { restaurantId }),
    updateRestaurant: (restaurantId, patch) => call('rest_update', { restaurantId, patch }),
    uploadImage: (_restaurantId, path, dataUrl) => upload(path, dataUrl),
    async deleteImage(restaurantId, path) {
      check(await b.remove(path))
      await call('rest_image_deleted', { restaurantId, path })
    },
    listCategories: (restaurantId) => call('rest_categories', { restaurantId }),
    createCategory: (restaurantId, input) => call('rest_category_save', { restaurantId, input }),
    updateCategory: (restaurantId, id, input) => call('rest_category_save', { restaurantId, id, input }),
    deleteCategory: (restaurantId, id, moveProductsTo) => call('rest_category_delete', { restaurantId, id, moveProductsTo }),
    moveCategory: (restaurantId, id, direction) => call('rest_category_move', { restaurantId, id, direction }),
    listProducts: (restaurantId) => call('rest_products', { restaurantId }),
    createProduct: (restaurantId, input) => call('rest_product_save', { restaurantId, input }),
    updateProduct: (restaurantId, id, input) => call('rest_product_save', { restaurantId, id, input }),
    async deleteProduct(restaurantId, id) {
      const path = await call<string | null>('rest_product_delete', { restaurantId, id })
      if (path) await b.remove(path) // best effort: the dish is already gone, a leftover file is harmless
    },
    listPromotions: (restaurantId) => call('rest_promotions', { restaurantId }),
    createPromotion: (restaurantId, input) => call('rest_promotion_save', { restaurantId, input }),
    updatePromotion: (restaurantId, id, input) => call('rest_promotion_save', { restaurantId, id, input }),
    deletePromotion: (restaurantId, id) => call('rest_promotion_delete', { restaurantId, id }),
    getDashboard: (restaurantId) => call('rest_dashboard', { restaurantId }),
    getReport: (restaurantId, range) => call('rest_report', { restaurantId, range }),
    listCustomers: (restaurantId) => call('rest_customers', { restaurantId }),
    getCustomer: (restaurantId, customerId) => call('rest_customer', { restaurantId, customerId }),
    listStaff: (restaurantId) => call('rest_staff', { restaurantId }),
  }

  const ordersApi: OrdersApi = {
    listOrders: (restaurantId, p) => call('orders_list', { ...p, restaurantId }),
    getOrderCounts: (restaurantId) => call('orders_counts', { restaurantId }),
    getOrder: (restaurantId, orderId) => call('orders_get', { restaurantId, orderId }),
    listKitchenOrders: (restaurantId) => call('orders_kitchen', { restaurantId }),
    updateOrderStatus: (restaurantId, orderId, next, reason) => call('orders_set_status', { restaurantId, orderId, next, reason }),
    createStaffOrder: (restaurantId, input) => call('orders_create', { restaurantId, input }),
    listTables: (restaurantId) => call('tables_list', { restaurantId }),
    createTable: (restaurantId, input) => call('tables_save', { restaurantId, input }),
    updateTable: (restaurantId, id, input) => call('tables_save', { restaurantId, id, input }),
    deleteTable: (restaurantId, id) => call('tables_delete', { restaurantId, id }),
    setTableStatus: (restaurantId, id, status) => call('tables_set_status', { restaurantId, id, status }),
  }

  const publicApi: PublicApi = {
    listRestaurants: (filters) => call('public_restaurants', filters),
    getHome: () => call('public_home'),
    getRestaurantBySlug: (slug) => call('public_menu', { slug }),
    resolveTable: (slug, tableId) => call('public_table', { slug, tableId }),
    createOrder: (input) => call('public_order_create', { input }),
    trackOrder: (orderId, token) => call('public_order_track', { orderId, token }),
  }
  return { api, restaurantApi, ordersApi, publicApi }
}
