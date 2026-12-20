// Mirrors the future Supabase schema. ids = UUID strings, timestamps = ISO strings, money = integer UZS.
export type PlatformRole = 'super_admin' | 'platform_admin' | 'customer'
export type RestaurantRole = 'restaurant_owner' | 'restaurant_manager' | 'waiter' | 'kitchen_staff'

export interface Profile {
  id: string
  full_name: string
  email: string
  phone: string
  avatar_url: string | null
  platform_role: PlatformRole
  status: 'active' | 'suspended' | 'invited'
  created_at: string
  last_sign_in_at: string | null
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
export type OpeningHours = Record<Weekday, { open: string; close: string; closed: boolean }>

export interface DeliverySettings {
  enabled: boolean
  fee: number
  min_order: number
  radius_km: number
  eta_minutes: number
}
export interface NotificationSettings { order_sound: boolean; email_on_order: boolean }

export type RestaurantStatus = 'pending' | 'active' | 'suspended' | 'rejected'

export interface Restaurant {
  id: string
  name: string
  slug: string
  logo_url: string | null
  cover_image_url: string | null
  description: string
  primary_color: string
  secondary_color: string
  address: string
  phone: string
  email: string
  opening_hours: OpeningHours
  delivery: DeliverySettings
  notifications: NotificationSettings
  social_links: Record<string, string>
  status: RestaurantStatus
  category: string
  owner_id: string
  plan_id: string
  created_at: string
  updated_at: string
}

export interface RestaurantMember {
  id: string
  restaurant_id: string
  user_id: string
  role: RestaurantRole
  status: 'active' | 'suspended' | 'invited'
  created_at: string
}

export interface RestaurantApplication {
  id: string
  restaurant_name: string
  owner_name: string
  email: string
  phone: string
  city: string
  address: string
  category: string
  message: string
  status: 'pending' | 'approved' | 'rejected'
  rejection_reason: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export interface SubscriptionPlan {
  id: string
  code: 'free' | 'starter' | 'pro' | 'enterprise' | (string & {})
  name: string
  price_monthly: number
  duration_days: number
  max_restaurants: number | null
  max_employees: number | null
  max_products: number | null
  features: string[]
  is_active: boolean
  sort_order: number
}

export interface Subscription {
  id: string
  restaurant_id: string
  plan_id: string
  status: 'trialing' | 'active' | 'past_due' | 'cancelled'
  current_period_start: string
  current_period_end: string
}

export type TableStatus = 'available' | 'occupied' | 'reserved' | 'cleaning'
export interface RestaurantTable {
  id: string
  restaurant_id: string
  name: string
  capacity: number
  status: TableStatus
  is_active: boolean
  created_at: string
}

export type OrderStatus = 'new' | 'accepted' | 'preparing' | 'ready' | 'served' | 'completed' | 'cancelled'
export type OrderType = 'dine_in' | 'delivery'
export interface OrderStatusEntry { status: OrderStatus; at: string; by: string | null }

export interface Order {
  id: string
  /** Per-restaurant sequence. */
  number: number
  restaurant_id: string
  type: OrderType
  table_id: string | null
  customer_name: string
  customer_phone: string | null
  delivery_address: string | null
  delivery_instructions: string | null
  notes: string | null
  status: OrderStatus
  subtotal: number
  delivery_fee: number
  /** Promotion discount in UZS, computed server-side. total = subtotal - discount + delivery_fee. */
  discount: number
  promotion_id: string | null
  total: number
  cancel_reason: string | null
  /** user id, null for guests (public ordering). */
  created_by: string | null
  created_at: string
  updated_at: string
  status_history: OrderStatusEntry[]
}

export interface Promotion {
  id: string
  restaurant_id: string
  title: string
  description: string
  /** Integer 1-90. */
  discount_percent: number
  /** Integer UZS, minimum subtotal (before discount). */
  min_order: number
  order_type: 'all' | OrderType
  starts_at: string
  ends_at: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface OrderItem {
  id: string
  order_id: string
  restaurant_id: string
  product_id: string
  name_snapshot: string
  /** Integer UZS, copied from the product at order time (server-side). */
  unit_price: number
  quantity: number
  notes: string | null
}

/** Public tracking: only the SHA-256 hash of the token is stored. */
export interface OrderTracking { order_id: string; token_hash: string }

/** Compact aggregated day (orders older than the full-detail window):
 * [orders (not cancelled), completed, revenue, dineIn orders, delivery orders, dineIn completed, delivery completed, dineIn revenue, delivery revenue]. */
export type DayStat = [number, number, number, number, number, number, number, number, number]

export interface ActivityLog {
  id: string
  actor_id: string
  actor_name: string
  action: string
  entity_type: string
  entity_id: string
  restaurant_id: string | null
  metadata: Record<string, unknown>
  created_at: string
}

export interface Notification {
  id: string
  title: string
  body: string
  type: 'info' | 'success' | 'warning' | 'danger'
  read_at: string | null
  link: string | null
  created_at: string
}

export interface PlatformSettings {
  support_email: string
  default_currency: 'UZS'
  maintenance_mode: boolean
  platform_name: string
  platform_slogan: string
  /** null = text wordmark. Otherwise the public URL of platform/logo.webp. */
  platform_logo_url: string | null
}

export interface Category {
  id: string
  restaurant_id: string
  name: string
  sort_order: number
  is_active: boolean
}

export interface Product {
  id: string
  restaurant_id: string
  category_id: string
  name: string
  description: string
  /** Integer UZS. */
  price: number
  image_url: string | null
  is_available: boolean
  is_popular: boolean
  created_at: string
  updated_at: string
}

export interface Customer {
  id: string
  restaurant_id: string
  name: string
  phone: string
  orders_count: number
  total_spent: number
  last_order_at: string | null
}

/** Roles that can be handed out via an invitation. super_admin is provisioned server-side only. */
export type InvitableRole = 'platform_admin' | RestaurantRole

export interface AdministratorInvitation {
  id: string
  email: string
  role: InvitableRole
  restaurant_id: string | null
  permissions: string[]
  /** SHA-256 (hex) of the raw token. The raw token is never stored. */
  token_hash: string
  status: 'pending' | 'accepted' | 'revoked' | 'expired'
  invited_by: string
  invited_by_name: string
  expires_at: string
  created_at: string
  accepted_at: string | null
  revoked_at: string | null
}

/** user_permission_overrides: restaurant_id null = platform scope. */
export interface UserPermissionOverride {
  id: string
  user_id: string
  restaurant_id: string | null
  permission: string
  effect: 'grant' | 'revoke'
}
