import type {
  ActivityLog, AdministratorInvitation, Category, Customer, DayStat, Order, OrderItem, OrderTracking, Product, RestaurantTable, UserPermissionOverride, Notification, OpeningHours, PlatformSettings, Profile, Restaurant, RestaurantApplication,
  RestaurantMember, Subscription, SubscriptionPlan, Weekday, Promotion,
} from '@/types/db'
import { buildCatalog } from './catalog'
import { DEFAULT_DELIVERY, DEFAULT_NOTIFY } from './defaults'
import { generateOrdering } from './orders'
import { mulberry32 } from './rng'

export { mulberry32 }

export interface DemoDb {
  profiles: Profile[]
  restaurants: Restaurant[]
  members: RestaurantMember[]
  applications: RestaurantApplication[]
  plans: SubscriptionPlan[]
  subscriptions: Subscription[]
  activity: ActivityLog[]
  notifications: Notification[]
  settings: PlatformSettings
  invitations: AdministratorInvitation[]
  overrides: UserPermissionOverride[]
  categories: Category[]
  products: Product[]
  customers: Customer[]
  tables: RestaurantTable[]
  promotions: Promotion[]
  /** Full orders: last 30 days only. Older days live in daily_stats. */
  orders: Order[]
  order_items: OrderItem[]
  order_tracking: OrderTracking[]
  /** restaurant_id -> UTC date -> compact aggregate (days older than the full-detail window). */
  daily_stats: Record<string, Record<string, DayStat>>
  /** Mirrors Supabase Storage: path -> data URL. */
  storage: Record<string, string>
}

const DAY = 86_400_000
const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

/** Shipped cover per restaurant type: the wide covers, or a dish photo where it fits better. */
const COVER: Record<string, string> = {
  Milliy: 'covers/milliy', Italyan: 'covers/italyan', Pitsa: 'covers/italyan', Kofexona: 'covers/kafe', Kafe: 'dishes/sirniki', Yevropa: 'covers/kafe',
  Mangal: 'dishes/shashlik', 'Fast food': 'dishes/burger', Osiyo: 'dishes/lagmon', Nonvoyxona: 'dishes/somsa', Salatlar: 'dishes/sezar',
  Yapon: 'covers/kafe', 'Dengiz mahsulotlari': 'covers/kafe',
}

export function slugify(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

const RESTAURANTS: [string, string, string][] = [
  ['Bella Restaurant', '#2F7D4F', 'Italyan'],
  ['Royal Food', '#C9A227', 'Milliy'],
  ['Urban Kitchen', '#2F6FB0', 'Fast food'],
  ['Silk Road Grill', '#A8402F', 'Mangal'],
  ['Green Garden Cafe', '#4F8A3C', 'Kafe'],
  ['Old Town Bistro', '#7A5230', 'Yevropa'],
  ['Sunrise Bakery', '#D08A2E', 'Nonvoyxona'],
  ['Blue Lagoon', '#2A7FA6', 'Dengiz mahsulotlari'],
  ['Pasta Corner', '#B84A4A', 'Italyan'],
  ['Spice Garden', '#B8662A', 'Osiyo'],
  ['Noor Palace', '#6B4FA0', 'Milliy'],
  ['Fresh Bowl', '#3E9A6B', 'Salatlar'],
  ['Smoke House BBQ', '#8A3B2B', 'Mangal'],
  ['Sakura Sushi', '#C4506E', 'Yapon'],
  ['Coffee Lab', '#6E4A32', 'Kofexona'],
  ['Midnight Burger', '#3A3F4A', 'Fast food'],
  ['Plov Center', '#A87B2A', 'Milliy'],
  ['Alpine Pizza', '#C2562F', 'Pitsa'],
  ['Lotus Thai', '#4B9A8A', 'Osiyo'],
  ['Harvest Table', '#7D8A3A', 'Yevropa'],
  ['Golden Samsa', '#C99A2E', 'Nonvoyxona'],
  ['Ocean Grill', '#2B6E8F', 'Dengiz mahsulotlari'],
  ['Maple Brunch', '#B07A3C', 'Kafe'],
  ['Tandir House', '#9A4A2B', 'Milliy'],
]

const FIRST = ['Aziz', 'Dilshod', 'Jasur', 'Sardor', 'Bekzod', 'Otabek', 'Rustam', 'Timur', 'Nodir', 'Sherzod', 'Javlon', 'Anvar']
const FEMALE = ['Malika', 'Dilnoza', 'Nigora', 'Madina', 'Zilola', 'Gulnora', 'Shahlo', 'Sevara', 'Lola', 'Feruza']
const LAST = ['Karimov', 'Rahimov', 'Yusupov', 'Tursunov', 'Abdullayev', 'Ismoilov', 'Saidov', 'Nazarov', 'Umarov', 'Sodiqov']
const CITIES = ['Toshkent', 'Samarqand', 'Buxoro', 'Andijon', 'Namangan', 'Fargʻona']

/** Fixed ids and no rng: adding or changing these never shifts the seeded random sequence. */
export function seedPromotions(restaurantId: string, now: number): Promotion[] {
  const iso = (ms: number) => new Date(ms).toISOString()
  const base = { restaurant_id: restaurantId, is_active: true }
  return [
    { ...base, id: 'promo-bella-1', title: 'Hafta oxiri chegirmasi', description: 'Zalda buyurtma berganlarga 10% chegirma.', discount_percent: 10, min_order: 100_000, order_type: 'dine_in',
      starts_at: iso(now - 14 * DAY), ends_at: null, created_at: iso(now - 14 * DAY), updated_at: iso(now - 14 * DAY) },
    { ...base, id: 'promo-bella-2', title: 'Yetkazib berishga 15%', description: 'Katta buyurtmalar uchun maxsus taklif.', discount_percent: 15, min_order: 200_000, order_type: 'delivery',
      starts_at: iso(now - DAY), ends_at: iso(now + 20 * DAY), created_at: iso(now - DAY), updated_at: iso(now - DAY) },
  ]
}

export function buildSeed(now = Date.now()): DemoDb {
  const rnd = mulberry32(20260101)
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]
  const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1))
  const hex = () => Math.floor(rnd() * 16).toString(16)
  const uuid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, hex)
  const iso = (ms: number) => new Date(ms).toISOString()
  const phone = () => `+9989${int(0, 9)}${int(1000000, 9999999)}`
  const fullName = () => {
    const f = rnd() < 0.5
    return f ? `${pick(FEMALE)} ${pick(LAST)}a` : `${pick(FIRST)} ${pick(LAST)}`
  }
  const emailOf = (name: string, i: number) =>
    `${slugify(name).replace(/-/g, '.')}${i}@example.uz`

  const mkProfile = (name: string, role: Profile['platform_role'], status: Profile['status'], daysAgo: number): Profile => ({
    id: uuid(), full_name: name, email: emailOf(name, int(1, 99)), phone: phone(), avatar_url: null,
    platform_role: role, status, created_at: iso(now - daysAgo * DAY),
    last_sign_in_at: status === 'invited' ? null : iso(now - int(0, 14) * DAY - int(0, 80000) * 1000),
  })

  const plans: SubscriptionPlan[] = [
    { id: uuid(), code: 'free', name: 'Free', price_monthly: 0, duration_days: 30, max_restaurants: 1, max_employees: 3, max_products: 30, features: ['basic_menu', 'qr_menu'], is_active: true, sort_order: 1 },
    { id: uuid(), code: 'starter', name: 'Starter', price_monthly: 199000, duration_days: 30, max_restaurants: 1, max_employees: 10, max_products: 150, features: ['basic_menu', 'qr_menu', 'kitchen_screen'], is_active: true, sort_order: 2 },
    { id: uuid(), code: 'pro', name: 'Pro', price_monthly: 499000, duration_days: 30, max_restaurants: 3, max_employees: 40, max_products: 600, features: ['basic_menu', 'qr_menu', 'kitchen_screen', 'analytics', 'promotions'], is_active: true, sort_order: 3 },
    { id: uuid(), code: 'enterprise', name: 'Enterprise', price_monthly: 1290000, duration_days: 30, max_restaurants: 20, max_employees: 500, max_products: 5000, features: ['basic_menu', 'qr_menu', 'kitchen_screen', 'analytics', 'promotions', 'priority_support'], is_active: true, sort_order: 4 },
  ]

  const profiles: Profile[] = []
  const superAdmin = mkProfile('Alisher Mirzayev', 'super_admin', 'active', 400)
  profiles.push(superAdmin)
  profiles.push(mkProfile('Nilufar Hamidova', 'platform_admin', 'active', 300))
  profiles.push(mkProfile('Bobur Qodirov', 'platform_admin', 'active', 200))
  profiles.push(mkProfile('Kamola Ergasheva', 'platform_admin', 'invited', 5))

  const restaurants: Restaurant[] = []
  const members: RestaurantMember[] = []
  const subscriptions: Subscription[] = []
  const planWeights = [0, 1, 1, 1, 2, 2, 2, 3]
  const hours = (): OpeningHours =>
    Object.fromEntries(WEEKDAYS.map((d) => [d, { open: '10:00', close: d === 'fri' || d === 'sat' ? '23:30' : '22:00', closed: false }])) as OpeningHours

  RESTAURANTS.forEach(([name, color, category], i) => {
    const age = i === 0 ? 360 : int(20, 340)
    const status: Restaurant['status'] = i === 0 ? 'active' : [5, 11, 19].includes(i) ? 'suspended' : 'active'
    const owner = mkProfile(fullName(), 'customer', 'active', age + 5)
    profiles.push(owner)
    const planIdx = i === 0 ? 2 : pick(planWeights)
    const plan = plans[planIdx]
    const r: Restaurant = {
      id: uuid(), name, slug: slugify(name), logo_url: null, cover_image_url: `/food/${COVER[category]}.webp`,
      description: `${name}: ${category.toLowerCase()} taomlari.`,
      primary_color: color, secondary_color: '#F8F6F0',
      address: `${pick(CITIES)}, ${pick(['Navoiy', 'Amir Temur', 'Mustaqillik', 'Bobur'])} koʻchasi ${int(1, 120)}`,
      phone: phone(), email: `info@${slugify(name)}.uz`, opening_hours: hours(), delivery: { ...DEFAULT_DELIVERY }, notifications: { ...DEFAULT_NOTIFY }, social_links: { instagram: `https://instagram.com/${slugify(name).replace(/-/g, '_')}` },
      status, category, owner_id: owner.id, plan_id: plan.id,
      created_at: iso(now - age * DAY), updated_at: iso(now - int(0, age) * DAY),
    }
    restaurants.push(r)
    members.push({ id: uuid(), restaurant_id: r.id, user_id: owner.id, role: 'restaurant_owner', status: 'active', created_at: r.created_at })
    const start = now - int(0, 29) * DAY
    subscriptions.push({
      id: uuid(), restaurant_id: r.id, plan_id: plan.id,
      status: status === 'suspended' ? 'past_due' : planIdx === 0 ? 'trialing' : 'active',
      current_period_start: iso(start), current_period_end: iso(start + 30 * DAY),
    })
  })

  const bella = restaurants[0]
  const kitchen = mkProfile('Ulugʻbek Shermatov', 'customer', 'active', 120)
  const manager = mkProfile('Sabina Aliyeva', 'customer', 'active', 150)
  const waiter = mkProfile('Doniyor Xolmatov', 'customer', 'active', 90)
  profiles.push(kitchen, manager, waiter)
  members.push(
    { id: uuid(), restaurant_id: bella.id, user_id: kitchen.id, role: 'kitchen_staff', status: 'active', created_at: kitchen.created_at },
    { id: uuid(), restaurant_id: bella.id, user_id: manager.id, role: 'restaurant_manager', status: 'active', created_at: manager.created_at },
    { id: uuid(), restaurant_id: bella.id, user_id: waiter.id, role: 'waiter', status: 'active', created_at: waiter.created_at },
  )
  while (profiles.length < 40) profiles.push(mkProfile(fullName(), 'customer', rnd() < 0.1 ? 'suspended' : 'active', int(1, 250)))

  const appNames = ['Tashkent Terrace', 'Chorsu Kebab', 'Nur Cafe', 'Zarafshon Grill', 'Rainbow Sweets', 'Orzu Lounge', 'Baraka Food', 'City Wok', 'Old Samarkand', 'Pearl Dining', 'Metro Burger']
  const applications: RestaurantApplication[] = appNames.map((n, i) => {
    const status: RestaurantApplication['status'] = i < 8 ? 'pending' : i === 8 ? 'approved' : 'rejected'
    const created = now - (i < 8 ? int(0, 9) : int(15, 60)) * DAY
    const owner = fullName()
    return {
      id: uuid(), restaurant_name: n, owner_name: owner, email: emailOf(owner, i), phone: phone(), city: pick(CITIES),
      address: `${pick(['Navoiy', 'Amir Temur', 'Bobur'])} koʻchasi ${int(1, 90)}`,
      category: pick(['Milliy', 'Kafe', 'Fast food', 'Yevropa']), message: 'Platformaga qoʻshilmoqchimiz.',
      status, rejection_reason: status === 'rejected' ? 'Hujjatlar toʻliq emas' : null,
      reviewed_by: status === 'pending' ? null : superAdmin.id,
      reviewed_at: status === 'pending' ? null : iso(created + DAY), created_at: iso(created),
    }
  })

  const actions: [string, string][] = [
    ['restaurant.approved', 'restaurant'], ['restaurant.suspended', 'restaurant'], ['restaurant.reactivated', 'restaurant'],
    ['application.rejected', 'application'], ['plan.updated', 'plan'], ['settings.updated', 'settings'], ['admin.invited', 'profile'],
  ]
  const actors = profiles.slice(0, 3)
  const activity: ActivityLog[] = Array.from({ length: 40 }, (_, i) => {
    const [action, entity_type] = pick(actions)
    const actor = pick(actors)
    const r = pick(restaurants)
    return {
      id: uuid(), actor_id: actor.id, actor_name: actor.full_name, action, entity_type,
      entity_id: r.id, restaurant_id: entity_type === 'restaurant' ? r.id : null,
      metadata: entity_type === 'restaurant' ? { name: r.name } : {},
      created_at: iso(now - i * 5 * 3_600_000 - int(0, 3_000_000)),
    }
  })

  const nt: Notification[] = [
    ['info', 'Yangi ariza', 'Tashkent Terrace roʻyxatdan oʻtish uchun ariza yubordi.', '/platform/applications'],
    ['warning', 'Obuna muddati tugamoqda', '3 ta restoranning obunasi 7 kun ichida tugaydi.', '/platform/subscriptions'],
    ['success', 'Restoran tasdiqlandi', 'Bella Restaurant platformada faol.', '/platform/restaurants'],
    ['danger', 'Toʻlov amalga oshmadi', 'Smoke House BBQ obunasi toʻlanmagan.', '/platform/subscriptions'],
    ['info', 'Yangi ariza', 'Chorsu Kebab ariza yubordi.', '/platform/applications'],
    ['success', 'Administrator qoʻshildi', 'Bobur Qodirov administrator sifatida qoʻshildi.', '/platform/admins'],
    ['warning', 'Restoran toʻxtatildi', 'Old Town Bistro vaqtincha toʻxtatildi.', '/platform/restaurants'],
    ['info', 'Tizim yangilandi', 'Platforma yangi versiyaga yangilandi.', null],
    ['success', 'Reja yangilandi', 'Pro rejasi narxi yangilandi.', '/platform/subscriptions'],
    ['info', 'Yangi ariza', 'Nur Cafe ariza yubordi.', '/platform/applications'],
  ].map(([type, title, body, link], i) => ({
    id: uuid(), type: type as Notification['type'], title: title as string, body: body as string, link: link as string | null,
    read_at: i > 5 ? iso(now - i * DAY) : null, created_at: iso(now - i * 9 * 3_600_000),
  }))

  const nilufar = profiles[1]
  const bobur = profiles[2]
  const g = (user_id: string, permission: string, restaurant_id: string | null = null): UserPermissionOverride => ({ id: uuid(), user_id, restaurant_id, permission, effect: 'grant' })
  const overrides: UserPermissionOverride[] = [
    ...['restaurants.view', 'applications.review', 'analytics.view'].map((p) => g(nilufar.id, p)),
    ...['support.access', 'users.view', 'admins.view'].map((p) => g(bobur.id, p)),
    g(manager.id, 'staff.manage', bella.id), g(manager.id, 'menu.manage', bella.id), g(manager.id, 'orders.view', bella.id),
    { id: uuid(), user_id: waiter.id, restaurant_id: bella.id, permission: 'tables.view', effect: 'revoke' },
  ]
  const inv = (email: string, role: AdministratorInvitation['role'], restaurant_id: string | null, permissions: string[], status: AdministratorInvitation['status'], daysAgo: number): AdministratorInvitation => ({
    id: uuid(), email, role, restaurant_id, permissions, token_hash: Array.from({ length: 64 }, hex).join(''), status,
    invited_by: superAdmin.id, invited_by_name: superAdmin.full_name,
    expires_at: iso(now + (7 - daysAgo) * DAY), created_at: iso(now - daysAgo * DAY),
    accepted_at: status === 'accepted' ? iso(now - (daysAgo - 1) * DAY) : null, revoked_at: status === 'revoked' ? iso(now - (daysAgo - 1) * DAY) : null,
  })
  const invitations: AdministratorInvitation[] = [
    inv('feruza.admin@example.uz', 'restaurant_manager', bella.id, ['menu.manage', 'orders.view'], 'pending', 1),
    inv('sanjar.ops@example.uz', 'restaurant_manager', restaurants[1].id, ['orders.view', 'orders.manage'], 'pending', 3),
    inv('bobur.q@example.uz', 'platform_admin', null, ['support.access', 'users.view'], 'accepted', 6),
    inv('old.invite@example.uz', 'waiter', bella.id, ['orders.view', 'orders.manage', 'tables.view'], 'revoked', 4),
  ]

  const catalog = buildCatalog(restaurants, now)
  const ordering = generateOrdering(restaurants, catalog.products, catalog.customers, now)
  return {
    profiles, restaurants, members, applications, plans, subscriptions, activity, notifications: nt, invitations, overrides,
    ...catalog, ...ordering, promotions: seedPromotions(bella.id, now), order_tracking: [], storage: {},
    settings: {
      support_email: 'support@nexora.uz', default_currency: 'UZS', maintenance_mode: false,
      platform_name: 'NEXORA', platform_slogan: 'One Platform. Every Restaurant.', platform_logo_url: null,
    },
  }
}

export const SEED = buildSeed()
export const DEMO = {
  superAdmin: SEED.profiles[0],
  bellaRestaurantId: SEED.restaurants[0].id,
  bellaOwner: SEED.profiles.find((p) => p.id === SEED.restaurants[0].owner_id)!,
  limitedAdmin: SEED.profiles[1],
  bellaWaiter: SEED.profiles.find((p) => p.full_name === 'Doniyor Xolmatov')!,
  bellaManager: SEED.profiles.find((p) => p.full_name === 'Sabina Aliyeva')!,
  bellaKitchen: SEED.profiles.find((p) => p.full_name === 'Ulugʻbek Shermatov')!,
}
