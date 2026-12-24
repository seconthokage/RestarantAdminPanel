import type { AdministratorInvitation, Notification, Profile, Restaurant, RestaurantApplication, SubscriptionPlan } from '@/types/db'
import type { PlatformApi, Range, SeriesPoint, SortDir } from '../types'
import { dayRows, type DayRow } from './stats'
import { slugify } from './seed'
import { actorRef, db, getActor, makeLog, paginate, q, requirePlatform, requireSuperAdmin, state, uid, wait } from './auth'
import { adminMethods, issue, toItem, urlFor } from './admins'
import { ROLE_DEFAULTS } from '@/features/administrators/permissions'
import { z } from 'zod'
import { applicationSchema } from '@/features/applications/schemas'
import { hasPlatformPerm } from '@/features/administrators/permissions'
import { isValidImageDataUrl } from '@/lib/image'
import { ForbiddenError, RuleError } from '../errors'
import { DEFAULT_DELIVERY, DEFAULT_NOTIFY } from './defaults'

const DAY = 86_400_000
const PLATFORM_LOGO = 'platform/logo.webp'

const logEntry = (action: string, entity_type: string, entity_id: string, restaurant_id: string | null, metadata: Record<string, unknown> = {}) =>
  makeLog(actorRef(getActor()), action, entity_type, entity_id, restaurant_id, metadata)
const dir = (d: SortDir | undefined) => (d === 'asc' ? 1 : -1)

/** Subscription revenue model (demo): every paying subscription (status active or past_due, price > 0)
 * earns price_monthly / 30 for each day since its restaurant was created, under its current plan.
 * Daily ranges bucket per day, 12m buckets per calendar month. */
function subscriptionRevenue(range: Range) {
  const d = db()
  const now = Date.now()
  const monthly = range === '12m'
  const price = new Map(d.plans.map((p) => [p.id, p.price_monthly]))
  const created = new Map(d.restaurants.map((r) => [r.id, new Date(r.created_at).getTime()]))
  const paying = d.subscriptions.filter((s) => (s.status === 'active' || s.status === 'past_due') && (price.get(s.plan_id) ?? 0) > 0)
  const today = new Date(now)
  const start = monthly
    ? Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 1)
    : now - ((range === '30d' ? 30 : 90) - 1) * DAY
  const buckets = new Map<string, number>()
  const byPlan = new Map<string, number>()
  for (let ts = start; ts <= now; ts += DAY) buckets.set(new Date(ts).toISOString().slice(0, monthly ? 7 : 10), 0)
  for (let ts = start; ts <= now; ts += DAY) {
    const key = new Date(ts).toISOString().slice(0, monthly ? 7 : 10)
    for (const sub of paying) {
      if ((created.get(sub.restaurant_id) ?? 0) > ts) continue
      const amount = (price.get(sub.plan_id) ?? 0) / 30
      buckets.set(key, buckets.get(key)! + amount)
      byPlan.set(sub.plan_id, (byPlan.get(sub.plan_id) ?? 0) + amount)
    }
  }
  return {
    series: [...buckets].map(([date, value]) => ({ date, value: Math.round(value) })),
    byPlan,
    mrr: paying.reduce((sum, x) => sum + (price.get(x.plan_id) ?? 0), 0),
    paying: paying.length,
  }
}

function seriesFor(range: Range, pick: (o: DayRow) => number, restaurantId?: string): SeriesPoint[] {
  const rows = dayRows(db(), restaurantId)
  const now = new Date()
  const monthly = range === '12m'
  const buckets = new Map<string, number>()
  if (monthly) {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
      buckets.set(d.toISOString().slice(0, 7), 0)
    }
  } else {
    const days = range === '30d' ? 30 : 90
    for (let i = days - 1; i >= 0; i--) buckets.set(new Date(now.getTime() - i * DAY).toISOString().slice(0, 10), 0)
  }
  for (const o of rows) {
    const key = o.date.slice(0, monthly ? 7 : 10)
    if (buckets.has(key)) buckets.set(key, buckets.get(key)! + pick(o))
  }
  return [...buckets].map(([date, value]) => ({ date, value }))
}

export const demoApi: PlatformApi = {
  async getOverview() {
    await wait()
    requirePlatform()
    const d = db()
    const rev = subscriptionRevenue('12m')
    const count = (st: Restaurant['status']) => d.restaurants.filter((r) => r.status === st).length
    const growth = rev.series.map(({ date }) => {
      const [y, m] = date.split('-').map(Number)
      const end = Date.UTC(y, m, 1)
      return { date, value: d.restaurants.filter((r) => new Date(r.created_at).getTime() < end).length }
    })
    return {
      restaurants: { total: d.restaurants.length, active: count('active'), suspended: count('suspended'), pending: count('pending') },
      pendingApplications: d.applications.filter((a) => a.status === 'pending').length,
      users: d.profiles.length,
      totalOrders: dayRows(d).reduce((n, r) => n + r.n, 0),
      revenueMonth: rev.series[rev.series.length - 1]?.value ?? 0,
      mrr: rev.mrr,
      plansBreakdown: d.plans.map((p) => ({ code: p.code, name: p.name, count: d.subscriptions.filter((s) => s.plan_id === p.id && (s.status === 'active' || s.status === 'trialing' || s.status === 'past_due')).length })),
      restaurantGrowth: growth,
      ordersMonthly: seriesFor('12m', (r) => r.n),
      recentActivity: d.activity.slice(0, 8),
      recentRestaurants: [...d.restaurants].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5),
    }
  },

  async listRestaurants({ search, status = 'all', planId = 'all', sort = 'created_at', dir: sd = 'desc', page, pageSize }) {
    await wait()
    requirePlatform('restaurants.view')
    const d = db()
    const owners = new Map(d.profiles.map((p) => [p.id, p.full_name]))
    const plans = new Map(d.plans.map((p) => [p.id, p.code]))
    const counts = new Map<string, number>()
    for (const o of dayRows(d)) counts.set(o.restaurant_id, (counts.get(o.restaurant_id) ?? 0) + o.done)
    let items = d.restaurants.map((r) => ({ ...r, plan_code: plans.get(r.plan_id) ?? '', owner_name: owners.get(r.owner_id) ?? '', orders_count: counts.get(r.id) ?? 0 }))
    const s = q(search)
    if (s) items = items.filter((r) => r.name.toLowerCase().includes(s) || r.owner_name.toLowerCase().includes(s))
    if (status !== 'all') items = items.filter((r) => r.status === status)
    if (planId !== 'all') items = items.filter((r) => r.plan_id === planId)
    const k = dir(sd)
    items.sort((a, b) => k * (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'orders' ? a.orders_count - b.orders_count : a.created_at.localeCompare(b.created_at)))
    return paginate(items, page, pageSize)
  },

  async getRestaurant(id) {
    await wait()
    requirePlatform('restaurants.view')
    const d = db()
    const r = d.restaurants.find((x) => x.id === id)
    if (!r) throw new Error('Restaurant not found')
    const since = Date.now() - 30 * DAY
    const all = dayRows(d, id)
    const since30 = new Date(since).toISOString().slice(0, 10)
    const recent = all.filter((o) => o.date >= since30)
    const plan = d.plans.find((p) => p.id === r.plan_id)
    return {
      ...r,
      plan_code: plan?.code ?? '',
      plan_name: plan?.name ?? '',
      owner_name: d.profiles.find((p) => p.id === r.owner_id)?.full_name ?? '',
      orders_count: all.reduce((n, o) => n + o.done, 0),
      subscription: d.subscriptions.find((s) => s.restaurant_id === id) ?? null,
      orders30d: recent.reduce((n, o) => n + o.done, 0),
      revenue30d: recent.reduce((n, o) => n + o.rev, 0),
      ordersSeries30d: seriesFor('30d', (o) => o.done, id),
      members: d.members.filter((m) => m.restaurant_id === id).map((m) => {
        const u = d.profiles.find((p) => p.id === m.user_id)
        return { ...m, full_name: u?.full_name ?? '', email: u?.email ?? '' }
      }),
    }
  },

  async suspendRestaurant(id, reason) {
    await wait()
    requirePlatform('restaurants.manage')
    const r = db().restaurants.find((x) => x.id === id)
    if (!r) throw new Error('Restaurant not found')
    if (r.status !== 'active') throw new Error('Only active restaurants can be suspended')
    if (reason.trim().length < 5) throw new Error('Reason is required (min 5 characters)')
    state().setDb((d) => ({
      ...d,
      restaurants: d.restaurants.map((x) => (x.id === id ? { ...x, status: 'suspended', updated_at: new Date().toISOString() } : x)),
      activity: [logEntry('restaurant.suspended', 'restaurant', id, id, { name: r.name, reason }), ...d.activity],
    }))
  },

  async reactivateRestaurant(id) {
    await wait()
    requirePlatform('restaurants.manage')
    const r = db().restaurants.find((x) => x.id === id)
    if (!r) throw new Error('Restaurant not found')
    if (r.status !== 'suspended') throw new Error('Only suspended restaurants can be reactivated')
    state().setDb((d) => ({
      ...d,
      restaurants: d.restaurants.map((x) => (x.id === id ? { ...x, status: 'active', updated_at: new Date().toISOString() } : x)),
      activity: [logEntry('restaurant.reactivated', 'restaurant', id, id, { name: r.name }), ...d.activity],
    }))
  },

  async submitApplication(input) {
    await wait()
    let v: ReturnType<ReturnType<typeof applicationSchema>['parse']>
    try { v = applicationSchema((c) => c).parse(input) } catch { throw new RuleError('invalid_input') }
    if (db().applications.some((a) => a.status === 'pending' && a.email.toLowerCase() === v.email)) throw new RuleError('duplicate_application')
    const now = new Date().toISOString()
    const app: RestaurantApplication = { id: uid(), ...v, status: 'pending', rejection_reason: null, reviewed_by: null, reviewed_at: null, created_at: now }
    const note: Notification = { id: uid(), type: 'info', title: 'Yangi ariza', body: `${v.restaurant_name} ariza yubordi.`, link: '/platform/applications', read_at: null, created_at: now }
    state().setDb((s) => ({ ...s, applications: [app, ...s.applications], notifications: [note, ...s.notifications] }))
  },

  async listApplications({ status = 'all', search, page, pageSize }) {
    await wait()
    requirePlatform('applications.review')
    const s = q(search)
    let items = db().applications.filter((a) => status === 'all' || a.status === status)
    if (s) items = items.filter((a) => a.restaurant_name.toLowerCase().includes(s) || a.owner_name.toLowerCase().includes(s) || a.email.toLowerCase().includes(s))
    items = [...items].sort((a, b) => b.created_at.localeCompare(a.created_at))
    return paginate(items, page, pageSize)
  },

  async getApplicationCounts() {
    await wait(120)
    requirePlatform('applications.review')
    const apps = db().applications
    return {
      pending: apps.filter((a) => a.status === 'pending').length,
      approved: apps.filter((a) => a.status === 'approved').length,
      rejected: apps.filter((a) => a.status === 'rejected').length,
    }
  },

  async approveApplication(id) {
    await wait()
    requirePlatform('applications.review')
    const d = db()
    const app = d.applications.find((a) => a.id === id)
    if (!app) throw new Error('Application not found')
    if (app.status !== 'pending') throw new Error('Only pending applications can be approved')
    const now = new Date().toISOString()
    const base = slugify(app.restaurant_name) || 'restaurant'
    let slug = base
    for (let i = 2; d.restaurants.some((r) => r.slug === slug); i++) slug = `${base}-${i}`
    const free = d.plans.find((p) => p.code === 'free') ?? d.plans[0]
    const owner: Profile = {
      id: uid(), full_name: app.owner_name, email: app.email, phone: app.phone, avatar_url: null,
      platform_role: 'customer', status: 'invited', created_at: now, last_sign_in_at: null,
    }
    const restaurant: Restaurant = {
      id: uid(), name: app.restaurant_name, slug, logo_url: null, cover_image_url: null, description: '',
      primary_color: '#263C2D', secondary_color: '#F8F6F0', address: `${app.city}, ${app.address}`, phone: app.phone, email: app.email,
      delivery: { ...DEFAULT_DELIVERY }, notifications: { ...DEFAULT_NOTIFY },
      opening_hours: d.restaurants[0].opening_hours, social_links: {}, status: 'active', category: app.category,
      owner_id: owner.id, plan_id: free.id, created_at: now, updated_at: now,
    }
    const me = getActor()
    const { inv, token } = await issue({
      id: uid(), email: app.email, role: 'restaurant_owner', restaurant_id: restaurant.id, permissions: [...ROLE_DEFAULTS.restaurant_owner], token_hash: '', status: 'pending',
      invited_by: me.profile.id, invited_by_name: me.name, expires_at: '', created_at: now, accepted_at: null, revoked_at: null,
    } satisfies AdministratorInvitation)
    state().setDb((s) => ({
      ...s,
      profiles: [owner, ...s.profiles],
      restaurants: [restaurant, ...s.restaurants],
      members: [{ id: uid(), restaurant_id: restaurant.id, user_id: owner.id, role: 'restaurant_owner', status: 'invited', created_at: now }, ...s.members],
      subscriptions: [{ id: uid(), restaurant_id: restaurant.id, plan_id: free.id, status: 'trialing', current_period_start: now, current_period_end: new Date(Date.now() + 30 * DAY).toISOString() }, ...s.subscriptions],
      applications: s.applications.map((a): RestaurantApplication => a.id === id ? { ...a, status: 'approved', reviewed_by: getActor().profile.id, reviewed_at: now } : a),
      activity: [logEntry('restaurant.approved', 'restaurant', restaurant.id, restaurant.id, { name: restaurant.name }), ...s.activity],
      invitations: [inv, ...s.invitations],
    }))
    return { restaurant, invitation: toItem(inv), inviteUrl: urlFor(token) }
  },

  async rejectApplication(id, reason) {
    await wait()
    requirePlatform('applications.review')
    const app = db().applications.find((a) => a.id === id)
    if (!app) throw new Error('Application not found')
    if (app.status !== 'pending') throw new Error('Only pending applications can be rejected')
    if (reason.trim().length < 5) throw new Error('Reason is required (min 5 characters)')
    const now = new Date().toISOString()
    state().setDb((s) => ({
      ...s,
      applications: s.applications.map((a): RestaurantApplication => a.id === id ? { ...a, status: 'rejected', rejection_reason: reason, reviewed_by: getActor().profile.id, reviewed_at: now } : a),
      activity: [logEntry('application.rejected', 'application', id, null, { name: app.restaurant_name, reason }), ...s.activity],
    }))
  },

  async listPlans() {
    await wait()
    requirePlatform('subscriptions.view', 'restaurants.view')
    return [...db().plans].sort((a, b) => a.sort_order - b.sort_order)
  },

  async savePlan(plan) {
    await wait()
    requirePlatform('subscriptions.manage')
    if (!db().plans.some((p) => p.id === plan.id)) throw new Error('Plan not found')
    if (plan.price_monthly < 0) throw new Error('Price cannot be negative')
    if (db().plans.some((p) => p.id !== plan.id && p.code === plan.code)) throw new Error('Plan code already exists')
    state().setDb((s) => ({ ...s, plans: s.plans.map((p) => (p.id === plan.id ? plan : p)), activity: [logEntry('plan.updated', 'plan', plan.id, null, { name: plan.name }), ...s.activity] }))
    return plan
  },

  async createPlan(input) {
    await wait()
    requirePlatform('subscriptions.manage')
    if (db().plans.some((p) => p.code === input.code)) throw new Error('Plan code already exists')
    const plan: SubscriptionPlan = { ...input, id: uid() }
    state().setDb((s) => ({ ...s, plans: [...s.plans, plan], activity: [logEntry('plan.created', 'plan', plan.id, null, { name: plan.name }), ...s.activity] }))
    return plan
  },

  async listSubscriptions({ search, status = 'all', planId = 'all', page, pageSize }) {
    await wait()
    requirePlatform('subscriptions.view')
    const d = db()
    const s = q(search)
    let items = d.subscriptions.map((x) => {
      const plan = d.plans.find((p) => p.id === x.plan_id)
      return { ...x, restaurant_name: d.restaurants.find((r) => r.id === x.restaurant_id)?.name ?? '', plan_name: plan?.name ?? '', price_monthly: plan?.price_monthly ?? 0 }
    })
    if (s) items = items.filter((x) => x.restaurant_name.toLowerCase().includes(s))
    if (status !== 'all') items = items.filter((x) => x.status === status)
    if (planId !== 'all') items = items.filter((x) => x.plan_id === planId)
    return paginate(items, page, pageSize)
  },

  async getRevenueSeries(range) {
    await wait()
    requirePlatform('analytics.view')
    return subscriptionRevenue(range).series
  },

  async getRevenueSummary(range) {
    await wait()
    requirePlatform('analytics.view')
    const r = subscriptionRevenue(range)
    return {
      total: r.series.reduce((s, p) => s + p.value, 0),
      mrr: r.mrr,
      arpu: r.paying ? Math.round(r.mrr / r.paying) : 0,
      paying: r.paying,
      byPlan: db().plans.map((p) => ({ plan_id: p.id, name: p.name, value: Math.round(r.byPlan.get(p.id) ?? 0) })),
    }
  },

  async getGmvSeries(range) {
    await wait()
    requirePlatform('analytics.view')
    return seriesFor(range, (o) => o.rev)
  },

  async getPlatformAnalytics(range) {
    await wait()
    requirePlatform('analytics.view')
    const d = db()
    const from = Date.now() - (range === '30d' ? 30 : range === '90d' ? 90 : 365) * DAY
    const fromKey = new Date(from).toISOString().slice(0, 10)
    const orders = dayRows(d).filter((o) => o.date >= fromKey)
    const names = new Map(d.restaurants.map((r) => [r.id, r.name]))
    const agg = new Map<string, { orders: number; revenue: number }>()
    for (const o of orders) {
      if (!o.done) continue
      const a = agg.get(o.restaurant_id) ?? { orders: 0, revenue: 0 }
      a.orders += o.done
      a.revenue += o.rev
      agg.set(o.restaurant_id, a)
    }
    const monthly = range === '12m'
    const newMap = new Map<string, number>()
    for (const r of d.restaurants) {
      if (new Date(r.created_at).getTime() < from) continue
      const k = r.created_at.slice(0, monthly ? 7 : 10)
      newMap.set(k, (newMap.get(k) ?? 0) + 1)
    }
    return {
      ordersSeries: seriesFor(range, (o) => o.n),
      newRestaurantsSeries: [...newMap].sort().map(([date, value]) => ({ date, value })),
      ordersByType: (['dine_in', 'delivery'] as const).map((type) => ({ type, count: orders.reduce((n, o) => n + (type === 'dine_in' ? o.dineN : o.delN), 0) })),
      restaurantsByStatus: (['active', 'pending', 'suspended', 'rejected'] as const).map((status) => ({ status, count: d.restaurants.filter((r) => r.status === status).length })),
      topRestaurants: [...agg].map(([restaurant_id, v]) => ({ restaurant_id, name: names.get(restaurant_id) ?? '', ...v })).sort((a, b) => b.orders - a.orders).slice(0, 10),
    }
  },

  async listActivity({ search, action = 'all', period = 'all', page, pageSize }) {
    await wait()
    requirePlatform('activity.view')
    const d = db()
    const s = q(search)
    const names = new Map(d.restaurants.map((r) => [r.id, r.name]))
    const since = period === 'all' ? 0 : period === 'today' ? new Date().setHours(0, 0, 0, 0) : Date.now() - (period === '7d' ? 7 : 30) * DAY
    let items = d.activity
      .filter((a) => (action === 'all' || a.action === action) && new Date(a.created_at).getTime() >= since)
      .map((a) => ({ ...a, restaurant_name: a.restaurant_id ? names.get(a.restaurant_id) ?? null : null }))
    if (s) items = items.filter((a) => a.actor_name.toLowerCase().includes(s) || a.entity_type.includes(s) || (a.restaurant_name ?? '').toLowerCase().includes(s) || JSON.stringify(a.metadata).toLowerCase().includes(s))
    return paginate(items, page, pageSize)
  },

  async listNotifications() {
    await wait(120)
    requirePlatform('notifications.view')
    return db().notifications
  },

  async markNotificationRead(id) {
    await wait(120)
    requirePlatform('notifications.view')
    if (!db().notifications.some((n) => n.id === id)) throw new Error('Notification not found')
    const now = new Date().toISOString()
    state().setDb((s) => ({ ...s, notifications: s.notifications.map((n) => (n.id === id && !n.read_at ? { ...n, read_at: now } : n)) }))
  },

  async markAllNotificationsRead() {
    await wait(120)
    requirePlatform('notifications.view')
    const now = new Date().toISOString()
    state().setDb((s) => ({ ...s, notifications: s.notifications.map((n) => (n.read_at ? n : { ...n, read_at: now })) }))
  },

  async listUsers({ search, role = 'all', status = 'all', sort = 'created_at', dir: sd = 'desc', page, pageSize }) {
    await wait()
    requirePlatform('users.view')
    const s = q(search)
    let items = db().profiles.filter((p) => (role === 'all' || p.platform_role === role) && (status === 'all' || p.status === status))
    if (s) items = items.filter((p) => p.full_name.toLowerCase().includes(s) || p.email.toLowerCase().includes(s))
    const k = dir(sd)
    items = [...items].sort((a, b) => k * (sort === 'name' ? a.full_name.localeCompare(b.full_name) : sort === 'last_sign_in_at' ? (a.last_sign_in_at ?? '').localeCompare(b.last_sign_in_at ?? '') : a.created_at.localeCompare(b.created_at)))
    return paginate(items, page, pageSize)
  },

  ...adminMethods,

  async getPublicBranding() {
    await wait(60)
    const { platform_name, platform_slogan, platform_logo_url } = db().settings
    return { name: platform_name, slogan: platform_slogan, logo_url: platform_logo_url }
  },

  async uploadPlatformImage(path, dataUrl) {
    await wait()
    const a = requireSuperAdmin()
    if (!hasPlatformPerm(a, 'settings.manage')) throw new ForbiddenError('settings.manage')
    if (path !== PLATFORM_LOGO) throw new ForbiddenError('storage_path')
    if (!isValidImageDataUrl(dataUrl)) throw new RuleError('invalid_image')
    state().setDb((s) => ({ ...s, storage: { ...s.storage, [path]: dataUrl }, activity: [logEntry('settings.image_uploaded', 'settings', 'platform', null, { path }), ...s.activity] }))
    return dataUrl
  },

  async deletePlatformImage(path) {
    await wait()
    const a = requireSuperAdmin()
    if (!hasPlatformPerm(a, 'settings.manage')) throw new ForbiddenError('settings.manage')
    if (path !== PLATFORM_LOGO) throw new ForbiddenError('storage_path')
    state().setDb((s) => {
      const { [path]: _gone, ...storage } = s.storage // eslint-disable-line @typescript-eslint/no-unused-vars
      return { ...s, storage, settings: { ...s.settings, platform_logo_url: null }, activity: [logEntry('settings.image_deleted', 'settings', 'platform', null, { path }), ...s.activity] }
    })
  },

  async getSettings() {
    await wait(120)
    requirePlatform('settings.manage')
    return db().settings
  },

  async updateSettings(patch) {
    await wait()
    const a = requirePlatform('settings.manage')
    const brandKeys = ['platform_name', 'platform_slogan', 'platform_logo_url'] as const
    const allowed = ['support_email', 'maintenance_mode', ...brandKeys]
    if (Object.keys(patch).some((k) => !allowed.includes(k))) throw new RuleError('invalid_input')
    // Platform branding is white-label identity: super_admin only (on top of settings.manage).
    if (brandKeys.some((k) => k in patch) && a.profile.platform_role !== 'super_admin') throw new ForbiddenError('super_admin_only')
    const check = <T,>(parse: () => T) => { try { return parse() } catch { throw new RuleError('invalid_input') } }
    const clean: Partial<typeof patch> = { ...patch }
    if (patch.platform_name !== undefined) clean.platform_name = check(() => z.string().trim().min(2).max(30).parse(patch.platform_name))
    if (patch.platform_slogan !== undefined) clean.platform_slogan = check(() => z.string().trim().max(60).parse(patch.platform_slogan))
    if (patch.platform_logo_url !== undefined && patch.platform_logo_url !== null && db().storage[PLATFORM_LOGO] !== patch.platform_logo_url) throw new RuleError('invalid_image')
    const next = { ...db().settings, ...clean }
    state().setDb((s) => ({ ...s, settings: next, activity: [logEntry('settings.updated', 'settings', 'platform', null, { fields: Object.keys(patch) }), ...s.activity] }))
    return next
  },

  async resetDemoData() {
    await wait()
    requireSuperAdmin()
    state().reset()
  },
}
