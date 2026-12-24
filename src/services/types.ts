import type {
  Category, Customer, DeliverySettings, NotificationSettings, OpeningHours, Order, OrderItem, OrderStatus, OrderType, Product, RestaurantTable, TableStatus,
  ActivityLog, AdministratorInvitation, InvitableRole, Notification, PlatformRole, PlatformSettings, Profile, Restaurant, RestaurantApplication,
  RestaurantMember, RestaurantRole, RestaurantStatus, Subscription, SubscriptionPlan, Promotion,
} from '@/types/db'

export interface Page<T> { items: T[]; total: number }
export interface PageParams { page?: number; pageSize?: number }
export type SortDir = 'asc' | 'desc'
export interface SortParams<K extends string> { sort?: K; dir?: SortDir }
export type Range = '30d' | '90d' | '12m'

export interface PlatformOverview {
  restaurants: { total: number; active: number; suspended: number; pending: number }
  pendingApplications: number
  users: number
  totalOrders: number
  /** Subscription revenue (prorated, see demo api) for the current calendar month so far. */
  revenueMonth: number
  mrr: number
  plansBreakdown: { code: string; name: string; count: number }[]
  restaurantGrowth: SeriesPoint[]
  ordersMonthly: SeriesPoint[]
  recentActivity: ActivityLog[]
  recentRestaurants: Restaurant[]
}

export interface SeriesPoint { date: string; value: number }

export interface PlatformAnalytics {
  ordersSeries: SeriesPoint[]
  newRestaurantsSeries: SeriesPoint[]
  restaurantsByStatus: { status: RestaurantStatus; count: number }[]
  ordersByType: { type: 'dine_in' | 'delivery'; count: number }[]
  topRestaurants: { restaurant_id: string; name: string; orders: number; revenue: number }[]
}

export interface RevenueSummary {
  total: number
  mrr: number
  arpu: number
  paying: number
  byPlan: { plan_id: string; name: string; value: number }[]
}

export type RestaurantListItem = Restaurant & { plan_code: string; owner_name: string; orders_count: number }
export type RestaurantDetail = RestaurantListItem & {
  subscription: Subscription | null
  plan_name: string
  orders30d: number
  revenue30d: number
  ordersSeries30d: SeriesPoint[]
  members: (RestaurantMember & { full_name: string; email: string })[]
}
export type SubscriptionListItem = Subscription & { restaurant_name: string; plan_name: string; price_monthly: number }
export type PlanInput = Omit<SubscriptionPlan, 'id'>
export type AdminRole = PlatformRole | RestaurantRole
export type AdminListItem = Profile & {
  role: AdminRole
  restaurant_name: string | null
  restaurant_id: string | null
  member_id: string | null
  /** Effective permissions in this row's scope (platform or that restaurant). */
  permissions: string[]
}
export type InvitationStatus = AdministratorInvitation['status']
/** The token hash never leaves the service. `status` already accounts for expiry. */
export type InvitationListItem = Omit<AdministratorInvitation, 'token_hash'> & { restaurant_name: string | null }
export interface InviteInput { email: string; role: InvitableRole; restaurantId: string | null; permissions: string[] }
export interface InviteResult { invitation: InvitationListItem; inviteUrl: string }
/** Approving an application creates the restaurant and the owner's invitation; the link is returned only here. */
export interface ApprovalResult extends InviteResult { restaurant: Restaurant }
export interface InvitationView { email: string; role: InvitableRole; restaurant_name: string | null; expires_at: string; status: 'pending' }
export interface MyPermissions {
  /** The caller's own fresh profile. */
  profile: Profile
  userId: string
  status: Profile['status']
  platformRole: PlatformRole
  platformPerms: string[]
  memberships: { restaurantId: string; restaurantName: string; role: RestaurantRole; perms: string[] }[]
}
export type ActivityListItem = ActivityLog & { restaurant_name: string | null }
export type ActivityPeriod = 'today' | '7d' | '30d' | 'all'

export interface PlatformApi {
  getOverview(): Promise<PlatformOverview>
  listRestaurants(p: PageParams & SortParams<'name' | 'created_at' | 'orders'> & { search?: string; status?: RestaurantStatus | 'all'; planId?: string | 'all' }): Promise<Page<RestaurantListItem>>
  getRestaurant(id: string): Promise<RestaurantDetail>
  suspendRestaurant(id: string, reason: string): Promise<void>
  reactivateRestaurant(id: string): Promise<void>
  /** Public (no actor): a restaurant owner asks to join. Rate limited. */
  submitApplication(input: ApplicationInput): Promise<void>
  listApplications(p: PageParams & { status?: RestaurantApplication['status'] | 'all'; search?: string }): Promise<Page<RestaurantApplication>>
  getApplicationCounts(): Promise<Record<RestaurantApplication['status'], number>>
  approveApplication(id: string): Promise<ApprovalResult>
  rejectApplication(id: string, reason: string): Promise<void>
  listPlans(): Promise<SubscriptionPlan[]>
  savePlan(plan: SubscriptionPlan): Promise<SubscriptionPlan>
  createPlan(input: PlanInput): Promise<SubscriptionPlan>
  listSubscriptions(p: PageParams & { search?: string; status?: Subscription['status'] | 'all'; planId?: string | 'all' }): Promise<Page<SubscriptionListItem>>
  /** Platform revenue = subscription revenue (not order GMV). */
  getRevenueSeries(range: Range): Promise<SeriesPoint[]>
  getRevenueSummary(range: Range): Promise<RevenueSummary>
  /** Gross merchandise value: sum of completed restaurant orders. */
  getGmvSeries(range: Range): Promise<SeriesPoint[]>
  getPlatformAnalytics(range: Range): Promise<PlatformAnalytics>
  listActivity(p: PageParams & { search?: string; action?: string | 'all'; period?: ActivityPeriod }): Promise<Page<ActivityListItem>>
  listNotifications(): Promise<Notification[]>
  markNotificationRead(id: string): Promise<void>
  markAllNotificationsRead(): Promise<void>
  listUsers(p: PageParams & SortParams<'name' | 'created_at' | 'last_sign_in_at'> & { search?: string; role?: PlatformRole | 'all'; status?: Profile['status'] | 'all' }): Promise<Page<Profile>>
  listAdmins(p: PageParams & { search?: string; role?: AdminRole | 'all'; status?: Profile['status'] | 'all' }): Promise<Page<AdminListItem>>
  inviteAdministrator(input: InviteInput): Promise<InviteResult>
  listInvitations(p: PageParams & { status?: InvitationStatus | 'all'; search?: string }): Promise<Page<InvitationListItem>>
  revokeInvitation(id: string): Promise<void>
  /** Rotates the token: the previous link stops working. */
  resendInvitation(id: string): Promise<InviteResult>
  /** Public (no actor). Throws InvitationInvalid. */
  getInvitationByToken(token: string): Promise<InvitationView>
  /** Public (no actor). The password is validated, never stored (Phase 6: Supabase Auth). */
  acceptInvitation(p: { token: string; fullName: string; password: string }): Promise<'accepted' | 'confirm_email'>
  suspendAdministrator(userId: string, reason: string): Promise<void>
  reactivateAdministrator(userId: string): Promise<void>
  updateAdministratorPermissions(userId: string, restaurantId: string | null, permissions: string[]): Promise<void>
  removeRestaurantMembership(memberId: string): Promise<void>
  listAdminActivity(userId: string, page?: number): Promise<Page<ActivityLog>>
  getMyPermissions(): Promise<MyPermissions>
  /** Active restaurants the current actor may invite staff into (for the invite form). */
  listInvitableRestaurants(p: { search?: string }): Promise<{ id: string; name: string }[]>
  /** Public (no actor): name, slogan and logo of the platform. */
  getPublicBranding(): Promise<PublicBranding>
  /** super_admin + settings.manage. `path` must be exactly platform/logo.webp. Returns the public URL. */
  uploadPlatformImage(path: string, dataUrl: string): Promise<string>
  deletePlatformImage(path: string): Promise<void>
  getSettings(): Promise<PlatformSettings>
  updateSettings(patch: Partial<PlatformSettings>): Promise<PlatformSettings>
  resetDemoData(): Promise<void>
}

export interface ApplicationInput {
  restaurant_name: string; owner_name: string; email: string; phone: string; city: string; address: string; category: string; message: string
}
export interface PublicBranding { name: string; slogan: string; logo_url: string | null }

/** Fields a restaurant member may change. Branding keys need branding.manage, everything else settings.manage. */
export interface RestaurantPatch {
  name?: string
  slug?: string
  description?: string
  address?: string
  phone?: string
  email?: string
  social_links?: Record<string, string>
  opening_hours?: OpeningHours
  delivery?: DeliverySettings
  notifications?: NotificationSettings
  logo_url?: string | null
  cover_image_url?: string | null
  primary_color?: string
  secondary_color?: string
}
export interface CategoryInput { name: string; is_active: boolean }
export interface ProductInput {
  category_id: string; name: string; description: string; price: number
  image_url: string | null; is_available: boolean; is_popular: boolean
}
export type ProductPatch = Partial<ProductInput>
export type PromotionInput = Omit<Promotion, 'id' | 'restaurant_id' | 'created_at' | 'updated_at'>
export interface RestaurantDashboard {
  today: { orders: number; pending: number; preparing: number; completed: number; revenue: number | null }
  revenueSeries: SeriesPoint[] | null
  popular: (Product & { category_name: string })[]
  recent: Order[]
  tables: { occupied: number; total: number }
}
export type ReportRange = '7d' | '30d' | '90d'
export interface RestaurantReport {
  revenueSeries: SeriesPoint[]
  ordersSeries: SeriesPoint[]
  orders: number
  revenue: number
  averageOrder: number
  /** Real: from order_items of completed orders (full detail exists for the last 30 days only). */
  topDishes: { id: string; name: string; units: number; revenue: number }[]
  typeSplit: { dine_in: { orders: number; revenue: number }; delivery: { orders: number; revenue: number } }
}
export interface CustomerDetail { customer: Customer; orders: Order[] }

/** Every method takes restaurantId but the service verifies the CURRENT actor's membership + permission (never trusts the UI). */
export interface RestaurantApi {
  getRestaurant(restaurantId: string): Promise<Restaurant>
  updateRestaurant(restaurantId: string, patch: RestaurantPatch): Promise<Restaurant>
  /** path: restaurants/{id}/logo.webp | cover.webp | products/{key}.webp. Returns the public URL. */
  uploadImage(restaurantId: string, path: string, dataUrl: string): Promise<string>
  deleteImage(restaurantId: string, path: string): Promise<void>
  listCategories(restaurantId: string): Promise<Category[]>
  createCategory(restaurantId: string, input: CategoryInput): Promise<Category>
  updateCategory(restaurantId: string, id: string, patch: Partial<CategoryInput>): Promise<Category>
  /** Fails with RuleError('category_has_products') unless moveProductsTo is given. */
  deleteCategory(restaurantId: string, id: string, moveProductsTo?: string): Promise<void>
  moveCategory(restaurantId: string, id: string, direction: 'up' | 'down'): Promise<void>
  listProducts(restaurantId: string): Promise<Product[]>
  createProduct(restaurantId: string, input: ProductInput): Promise<Product>
  updateProduct(restaurantId: string, id: string, patch: ProductPatch): Promise<Product>
  deleteProduct(restaurantId: string, id: string): Promise<void>
  getDashboard(restaurantId: string): Promise<RestaurantDashboard>
  getReport(restaurantId: string, range: ReportRange): Promise<RestaurantReport>
  listCustomers(restaurantId: string): Promise<Customer[]>
  getCustomer(restaurantId: string, customerId: string): Promise<CustomerDetail>
  listStaff(restaurantId: string): Promise<AdminListItem[]>
  /** promotions.manage. All four verify tenant ownership: foreign ids fail with RuleError('not_found'). */
  listPromotions(restaurantId: string): Promise<Promotion[]>
  createPromotion(restaurantId: string, input: PromotionInput): Promise<Promotion>
  updatePromotion(restaurantId: string, id: string, patch: Partial<PromotionInput>): Promise<Promotion>
  deletePromotion(restaurantId: string, id: string): Promise<void>
}

// ---- Phase 4: orders, tables, public ordering ----
export type OrderStatusFilter = OrderStatus | 'active' | 'all'
export type DatePreset = 'all' | 'today' | 'yesterday' | '7d' | '30d'
export type OrderListItem = Order & { items_count: number; table_name: string | null }
export type OrderDetail = Order & { items: OrderItem[]; table_name: string | null }
export type OrderCounts = Record<OrderStatus | 'active' | 'all', number>
export interface OrderListParams extends PageParams { status?: OrderStatusFilter; type?: OrderType | 'all'; search?: string; date?: DatePreset }
export interface OrderLineInput { productId: string; quantity: number; notes?: string | null }
export interface StaffOrderInput {
  type: OrderType
  tableId?: string | null
  items: OrderLineInput[]
  customerName?: string
  customerPhone?: string
  deliveryAddress?: string
  deliveryInstructions?: string
  notes?: string
}
export type TableListItem = RestaurantTable & { active_order: { id: string; number: number; total: number; status: OrderStatus; created_at: string } | null }
export interface TableInput { name: string; capacity: number }

export interface OrdersApi {
  listOrders(restaurantId: string, p: OrderListParams): Promise<Page<OrderListItem>>
  getOrderCounts(restaurantId: string): Promise<OrderCounts>
  getOrder(restaurantId: string, orderId: string): Promise<OrderDetail>
  /** Kitchen board: new/accepted/preparing/ready orders with their items (kitchen.view). */
  listKitchenOrders(restaurantId: string): Promise<OrderDetail[]>
  updateOrderStatus(restaurantId: string, orderId: string, next: OrderStatus, reason?: string): Promise<Order>
  createStaffOrder(restaurantId: string, input: StaffOrderInput): Promise<Order>
  listTables(restaurantId: string): Promise<TableListItem[]>
  createTable(restaurantId: string, input: TableInput): Promise<RestaurantTable>
  updateTable(restaurantId: string, id: string, patch: Partial<TableInput> & { is_active?: boolean }): Promise<RestaurantTable>
  /** RuleError('table_has_orders') while the table has active orders. */
  deleteTable(restaurantId: string, id: string): Promise<void>
  setTableStatus(restaurantId: string, id: string, status: TableStatus): Promise<RestaurantTable>
}

export interface PublicRestaurant {
  id: string; name: string; slug: string; logo_url: string | null; cover_image_url: string | null; description: string
  primary_color: string; secondary_color: string; address: string; phone: string; social_links: Record<string, string>
  opening_hours: Restaurant['opening_hours']; delivery: Restaurant['delivery']; is_open: boolean
  category: string; today_hours: PublicHoursToday
}
export interface PublicHoursToday { open: string; close: string; closed: boolean }
/** Public listing card. Only fields safe for anonymous visitors: no owner, staff emails, plan or internal settings. */
export interface PublicRestaurantCard {
  slug: string; name: string; category: string; description: string; address: string
  logo_url: string | null; cover_image_url: string | null; primary_color: string; secondary_color: string
  is_open: boolean; today_hours: PublicHoursToday
  delivery: { enabled: boolean; fee: number; min_order: number }
}
export interface PublicRestaurantFilters { search?: string; category?: string; openNow?: boolean; sort?: 'popular' | 'name' }
export interface PublicDish { id: string; name: string; description: string; price: number; image_url: string | null; restaurant_name: string; restaurant_slug: string }
export interface PublicHome { featured: PublicRestaurantCard[]; popularDishes: PublicDish[] }
/** `promotions`: only the ones running right now. */
export interface PublicMenu { restaurant: PublicRestaurant; categories: Category[]; products: Product[]; promotions: Promotion[] }
export interface PublicOrderInput {
  slug: string
  tableId?: string | null
  type: OrderType
  items: OrderLineInput[]
  customer: { name?: string; phone?: string; address?: string; instructions?: string }
  notes?: string
}
export interface PublicOrderResult { orderId: string; number: number; trackingToken: string }
export interface PublicTracking {
  number: number; status: OrderStatus; type: OrderType; restaurant_name: string; created_at: string; cancel_reason: string | null
  items: { name: string; quantity: number; unit_price: number }[]
  subtotal: number; discount: number; delivery_fee: number; total: number
  history: { status: OrderStatus; at: string }[]
}
/** Public (no actor): server-side authority. The client never sends prices or totals. */
export interface PublicApi {
  /** Active restaurants only. `popular` sorts by real order counts. */
  listRestaurants(filters: PublicRestaurantFilters): Promise<PublicRestaurantCard[]>
  /** Popular restaurants (real order counts) and popular dishes (available only, active restaurants only). */
  getHome(): Promise<PublicHome>
  getRestaurantBySlug(slug: string): Promise<PublicMenu>
  resolveTable(slug: string, tableId: string): Promise<{ id: string; name: string; capacity: number }>
  createOrder(input: PublicOrderInput): Promise<PublicOrderResult>
  trackOrder(orderId: string, trackingToken: string): Promise<PublicTracking>
}
