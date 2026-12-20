// Restaurant panel service (demo adapter). Same security model as Phase 2: every method resolves the CURRENT actor fresh from the
// db (getActor), takes restaurantId from the caller but VERIFIES the actor is an active member of it (super_admin allowed) and holds the
// needed permission. Ids, roles and permissions sent by the UI are never trusted. Phase 6: the same rules become RLS policies.
import { effectivePermissions, RESTAURANT_PERMISSIONS, type RestaurantPermission } from '@/features/administrators/permissions'
import {
  BRANDING_KEYS, brandingSchema, categorySchema, deliverySchema, fields, hoursSchema, notifySchema, productSchema, socialLinksSchema,
} from '@/features/restaurant/schemas'
import { promotionSchema } from '@/features/promotions/schemas'
import { isValidImageDataUrl } from '@/lib/image'
import type { Category, Product, Promotion, Restaurant } from '@/types/db'
import { ForbiddenError, RuleError } from '../errors'
import type { AdminListItem, RestaurantApi, RestaurantPatch, SeriesPoint } from '../types'
import { actorRef, db, getActor, makeLog, state, uid, wait } from './auth'
import { dayRows } from './stats'

const DAY = 86_400_000
const id = (c: string) => c
const validate = <T,>(parse: () => T): T => {
  try { return parse() } catch { throw new RuleError('invalid_input') }
}

/** Resolves actor + restaurant and checks tenant membership and (any of) the permissions. Throws ForbiddenError otherwise. */
export function access(restaurantId: string, ...anyOf: RestaurantPermission[]) {
  const a = getActor()
  const restaurant = db().restaurants.find((r) => r.id === restaurantId)
  if (!restaurant) throw new ForbiddenError('restaurant')
  const superAdmin = a.profile.platform_role === 'super_admin'
  let perms: string[]
  if (superAdmin) perms = [...RESTAURANT_PERMISSIONS]
  else {
    const m = a.memberships.find((x) => x.restaurant_id === restaurantId && x.status === 'active')
    if (!m || restaurant.status !== 'active') throw new ForbiddenError('not_member')
    perms = a.restaurantPerms[restaurantId] ?? []
  }
  if (anyOf.length && !anyOf.some((p) => perms.includes(p))) throw new ForbiddenError(anyOf.join('|'))
  return { a, restaurant, perms }
}

export type Access = ReturnType<typeof access>
const logOf = (x: Access, action: string, entity: string, entityId: string, meta: Record<string, unknown> = {}) =>
  makeLog(actorRef(x.a), action, entity, entityId, x.restaurant.id, meta)

const LOGO_PATH = (rid: string) => `restaurants/${rid}/logo.webp`
const COVER_PATH = (rid: string) => `restaurants/${rid}/cover.webp`
const PRODUCT_PATH = /^restaurants\/([0-9a-f-]{36})\/products\/[a-z0-9-]{8,64}\.webp$/

/** Returns the permission needed to write `path`, or throws when the path does not belong to this restaurant. */
function pathPermission(rid: string, path: string): RestaurantPermission {
  if (path === LOGO_PATH(rid) || path === COVER_PATH(rid)) return 'branding.manage'
  const m = PRODUCT_PATH.exec(path)
  if (m && m[1] === rid) return 'menu.manage'
  throw new ForbiddenError('storage_path')
}

/** An image URL may only point at something stored under the same restaurant (never arbitrary external URLs). */
function ownImage(rid: string, url: string | null, onlyPath?: string) {
  if (url === null) return
  const storage = db().storage
  const ok = onlyPath ? storage[onlyPath] === url : Object.entries(storage).some(([p, v]) => p.startsWith(`restaurants/${rid}/`) && v === url)
  if (!ok) throw new RuleError('invalid_image')
}

const dropImage = (storage: Record<string, string>, url: string | null) =>
  url ? Object.fromEntries(Object.entries(storage).filter(([, v]) => v !== url)) : storage

const sortCats = (c: Category[]) => [...c].sort((x, y) => x.sort_order - y.sort_order)
const nowIso = () => new Date().toISOString()

const dayKey = (iso: string) => iso.slice(0, 10)
function dailySeries(rows: { date: string; v: number }[], days: number): SeriesPoint[] {
  const buckets = new Map<string, number>()
  const now = Date.now()
  for (let i = days - 1; i >= 0; i--) buckets.set(dayKey(new Date(now - i * DAY).toISOString()), 0)
  for (const r of rows) if (buckets.has(r.date)) buckets.set(r.date, buckets.get(r.date)! + r.v)
  return [...buckets].map(([date, value]) => ({ date, value }))
}

/** Units per product from real order_items of completed orders (full detail exists for the last 30 days). */
function unitsByProduct(restaurantId: string, since: string) {
  const d = db()
  const ok = new Set(d.orders.filter((o) => o.restaurant_id === restaurantId && o.status === 'completed' && o.created_at >= since).map((o) => o.id))
  const units = new Map<string, number>()
  for (const i of d.order_items) if (ok.has(i.order_id)) units.set(i.product_id, (units.get(i.product_id) ?? 0) + i.quantity)
  return units
}

export const restaurantApi: RestaurantApi = {
  async getRestaurant(restaurantId) {
    await wait(120)
    return access(restaurantId).restaurant
  },

  async updateRestaurant(restaurantId, patch: RestaurantPatch) {
    await wait()
    const keys = Object.keys(patch) as (keyof RestaurantPatch)[]
    const known = ['name', 'slug', 'description', 'address', 'phone', 'email', 'social_links', 'opening_hours', 'delivery', 'notifications', ...BRANDING_KEYS]
    if (!keys.length || keys.some((k) => !known.includes(k))) throw new RuleError('invalid_input')
    const branding = keys.filter((k) => (BRANDING_KEYS as readonly string[]).includes(k))
    const general = keys.filter((k) => !branding.includes(k))
    // Both permission groups must be held for the groups present in the patch.
    const x = access(restaurantId, ...(general.length ? (['settings.manage'] as const) : (['branding.manage'] as const)))
    if (general.length && branding.length && !x.perms.includes('branding.manage')) throw new ForbiddenError('branding.manage')
    const f = fields(id)
    const next: Restaurant = { ...x.restaurant, updated_at: nowIso() }
    const set = <K extends keyof Restaurant>(k: K, v: Restaurant[K]) => { next[k] = v }
    if (patch.name !== undefined) set('name', validate(() => f.name.parse(patch.name)))
    if (patch.slug !== undefined) {
      const slug = validate(() => f.slug.parse(patch.slug))
      if (db().restaurants.some((r) => r.id !== restaurantId && r.slug === slug)) throw new RuleError('slug_taken')
      set('slug', slug)
    }
    if (patch.description !== undefined) set('description', validate(() => f.description.parse(patch.description)))
    if (patch.address !== undefined) set('address', validate(() => f.address.parse(patch.address)))
    if (patch.phone !== undefined) set('phone', validate(() => f.phone.parse(patch.phone)))
    if (patch.email !== undefined) set('email', validate(() => f.email.parse(patch.email)))
    if (patch.social_links !== undefined) set('social_links', validate(() => socialLinksSchema(id).parse(patch.social_links)) as Record<string, string>)
    if (patch.opening_hours !== undefined) set('opening_hours', validate(() => hoursSchema(id).parse(patch.opening_hours)))
    if (patch.delivery !== undefined) set('delivery', validate(() => deliverySchema(id).parse(patch.delivery)))
    if (patch.notifications !== undefined) set('notifications', validate(() => notifySchema().parse(patch.notifications)))
    if (patch.primary_color !== undefined || patch.secondary_color !== undefined) {
      const c = validate(() => brandingSchema(id).parse({ primary_color: patch.primary_color ?? next.primary_color, secondary_color: patch.secondary_color ?? next.secondary_color }))
      set('primary_color', c.primary_color)
      set('secondary_color', c.secondary_color)
    }
    let storage = db().storage
    if (patch.logo_url !== undefined) {
      ownImage(restaurantId, patch.logo_url, LOGO_PATH(restaurantId))
      if (patch.logo_url === null) storage = dropImage(storage, x.restaurant.logo_url)
      set('logo_url', patch.logo_url)
    }
    if (patch.cover_image_url !== undefined) {
      ownImage(restaurantId, patch.cover_image_url, COVER_PATH(restaurantId))
      if (patch.cover_image_url === null) storage = dropImage(storage, x.restaurant.cover_image_url)
      set('cover_image_url', patch.cover_image_url)
    }
    state().setDb((s) => ({
      ...s, storage,
      restaurants: s.restaurants.map((r) => (r.id === restaurantId ? next : r)),
      activity: [logOf(x, general.length ? 'restaurant.updated' : 'restaurant.branding_updated', 'restaurant', restaurantId, { name: next.name, fields: keys }), ...s.activity],
    }))
    return next
  },

  async uploadImage(restaurantId, path, dataUrl) {
    await wait()
    const x = access(restaurantId)
    const need = pathPermission(restaurantId, path)
    if (!x.perms.includes(need)) throw new ForbiddenError(need)
    if (!isValidImageDataUrl(dataUrl)) throw new RuleError('invalid_image')
    state().setDb((s) => ({ ...s, storage: { ...s.storage, [path]: dataUrl }, activity: [logOf(x, 'restaurant.image_uploaded', 'image', path, { path }), ...s.activity] }))
    return dataUrl
  },

  async deleteImage(restaurantId, path) {
    await wait()
    const x = access(restaurantId)
    const need = pathPermission(restaurantId, path)
    if (!x.perms.includes(need)) throw new ForbiddenError(need)
    const url = db().storage[path] ?? null
    state().setDb((s) => ({
      ...s,
      storage: dropImage(s.storage, url),
      restaurants: s.restaurants.map((r) => r.id !== restaurantId || !url ? r : { ...r, logo_url: r.logo_url === url ? null : r.logo_url, cover_image_url: r.cover_image_url === url ? null : r.cover_image_url }),
      products: s.products.map((p) => (p.restaurant_id === restaurantId && url && p.image_url === url ? { ...p, image_url: null } : p)),
      activity: [logOf(x, 'restaurant.image_deleted', 'image', path, { path }), ...s.activity],
    }))
  },

  async listCategories(restaurantId) {
    await wait(120)
    access(restaurantId)
    return sortCats(db().categories.filter((c) => c.restaurant_id === restaurantId))
  },

  async createCategory(restaurantId, input) {
    await wait()
    const x = access(restaurantId, 'categories.manage')
    const v = validate(() => categorySchema(id).parse(input))
    const mine = db().categories.filter((c) => c.restaurant_id === restaurantId)
    if (mine.some((c) => c.name.toLowerCase() === v.name.toLowerCase())) throw new RuleError('duplicate_name')
    const cat: Category = { id: uid(), restaurant_id: restaurantId, name: v.name, is_active: v.is_active, sort_order: mine.reduce((m, c) => Math.max(m, c.sort_order), -1) + 1 }
    state().setDb((s) => ({ ...s, categories: [...s.categories, cat], activity: [logOf(x, 'category.created', 'category', cat.id, { name: cat.name }), ...s.activity] }))
    return cat
  },

  async updateCategory(restaurantId, catId, patch) {
    await wait()
    const x = access(restaurantId, 'categories.manage')
    const cur = db().categories.find((c) => c.id === catId && c.restaurant_id === restaurantId)
    if (!cur) throw new RuleError('not_found')
    const v = validate(() => categorySchema(id).parse({ name: cur.name, is_active: cur.is_active, ...patch }))
    if (db().categories.some((c) => c.restaurant_id === restaurantId && c.id !== catId && c.name.toLowerCase() === v.name.toLowerCase())) throw new RuleError('duplicate_name')
    const next: Category = { ...cur, ...v }
    state().setDb((s) => ({ ...s, categories: s.categories.map((c) => (c.id === catId ? next : c)), activity: [logOf(x, 'category.updated', 'category', catId, { name: next.name }), ...s.activity] }))
    return next
  },

  async deleteCategory(restaurantId, catId, moveProductsTo) {
    await wait()
    const x = access(restaurantId, 'categories.manage')
    const cur = db().categories.find((c) => c.id === catId && c.restaurant_id === restaurantId)
    if (!cur) throw new RuleError('not_found')
    const has = db().products.some((p) => p.restaurant_id === restaurantId && p.category_id === catId)
    if (has) {
      if (!moveProductsTo) throw new RuleError('category_has_products')
      if (moveProductsTo === catId || !db().categories.some((c) => c.id === moveProductsTo && c.restaurant_id === restaurantId)) throw new RuleError('not_found')
    }
    state().setDb((s) => {
      const left = sortCats(s.categories.filter((c) => c.restaurant_id === restaurantId && c.id !== catId)).map((c, i) => ({ ...c, sort_order: i }))
      return {
        ...s,
        categories: [...s.categories.filter((c) => c.restaurant_id !== restaurantId), ...left],
        products: s.products.map((p) => (p.restaurant_id === restaurantId && p.category_id === catId ? { ...p, category_id: moveProductsTo!, updated_at: nowIso() } : p)),
        activity: [logOf(x, 'category.deleted', 'category', catId, { name: cur.name, movedTo: moveProductsTo ?? null }), ...s.activity],
      }
    })
  },

  async moveCategory(restaurantId, catId, direction) {
    await wait(150)
    const x = access(restaurantId, 'categories.manage')
    const list = sortCats(db().categories.filter((c) => c.restaurant_id === restaurantId))
    const i = list.findIndex((c) => c.id === catId)
    const j = direction === 'up' ? i - 1 : i + 1
    if (i < 0) throw new RuleError('not_found')
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    const order = new Map(list.map((c, n) => [c.id, n]))
    state().setDb((s) => ({
      ...s, categories: s.categories.map((c) => (order.has(c.id) ? { ...c, sort_order: order.get(c.id)! } : c)),
      activity: [logOf(x, 'category.reordered', 'category', catId, { direction }), ...s.activity],
    }))
  },

  async listProducts(restaurantId) {
    await wait(120)
    access(restaurantId)
    return db().products.filter((p) => p.restaurant_id === restaurantId)
  },

  async createProduct(restaurantId, input) {
    await wait()
    const x = access(restaurantId, 'menu.manage')
    const v = validate(() => productSchema(id).parse(input))
    if (!db().categories.some((c) => c.id === v.category_id && c.restaurant_id === restaurantId)) throw new RuleError('invalid_input')
    ownImage(restaurantId, v.image_url)
    const now = nowIso()
    const p: Product = { ...v, id: uid(), restaurant_id: restaurantId, created_at: now, updated_at: now }
    state().setDb((s) => ({ ...s, products: [p, ...s.products], activity: [logOf(x, 'product.created', 'product', p.id, { name: p.name }), ...s.activity] }))
    return p
  },

  async updateProduct(restaurantId, productId, patch) {
    await wait(150)
    const x = access(restaurantId, 'menu.manage')
    const cur = db().products.find((p) => p.id === productId && p.restaurant_id === restaurantId)
    if (!cur) throw new RuleError('not_found')
    const v = validate(() => productSchema(id).parse({
      category_id: cur.category_id, name: cur.name, description: cur.description, price: cur.price, image_url: cur.image_url, is_available: cur.is_available, is_popular: cur.is_popular, ...patch,
    }))
    if (!db().categories.some((c) => c.id === v.category_id && c.restaurant_id === restaurantId)) throw new RuleError('invalid_input')
    if (v.image_url !== cur.image_url) ownImage(restaurantId, v.image_url)
    const next: Product = { ...cur, ...v, updated_at: nowIso() }
    state().setDb((s) => ({
      ...s, storage: v.image_url !== cur.image_url && cur.image_url && !v.image_url ? dropImage(s.storage, cur.image_url) : s.storage,
      products: s.products.map((p) => (p.id === productId ? next : p)),
      activity: [logOf(x, 'product.updated', 'product', productId, { name: next.name, fields: Object.keys(patch) }), ...s.activity],
    }))
    return next
  },

  async deleteProduct(restaurantId, productId) {
    await wait()
    const x = access(restaurantId, 'menu.manage')
    const cur = db().products.find((p) => p.id === productId && p.restaurant_id === restaurantId)
    if (!cur) throw new RuleError('not_found')
    state().setDb((s) => ({
      ...s, storage: dropImage(s.storage, cur.image_url), products: s.products.filter((p) => p.id !== productId),
      activity: [logOf(x, 'product.deleted', 'product', productId, { name: cur.name }), ...s.activity],
    }))
  },

  async getDashboard(restaurantId) {
    await wait()
    const x = access(restaurantId, 'orders.view', 'analytics.view')
    const money = x.perms.includes('analytics.view')
    const d = db()
    const orders = d.orders.filter((o) => o.restaurant_id === restaurantId)
    const rows = dayRows(d, restaurantId)
    const today = dayKey(nowIso())
    const td = orders.filter((o) => dayKey(o.created_at) === today && o.status !== 'cancelled')
    const products = d.products.filter((p) => p.restaurant_id === restaurantId)
    const units = unitsByProduct(restaurantId, new Date(Date.now() - 30 * DAY).toISOString())
    const catName = new Map(d.categories.filter((c) => c.restaurant_id === restaurantId).map((c) => [c.id, c.name]))
    const popular = products.filter((p) => p.is_available)
      .sort((a, b) => (units.get(b.id) ?? 0) - (units.get(a.id) ?? 0) || Number(b.is_popular) - Number(a.is_popular))
      .slice(0, 5).map((p) => ({ ...p, category_name: catName.get(p.category_id) ?? '' }))
    const tables = d.tables.filter((t) => t.restaurant_id === restaurantId && t.is_active)
    return {
      today: {
        orders: td.length, pending: td.filter((o) => o.status === 'new').length, preparing: td.filter((o) => o.status === 'preparing').length,
        completed: td.filter((o) => o.status === 'completed').length,
        revenue: money ? td.filter((o) => o.status === 'completed').reduce((s, o) => s + o.total, 0) : null,
      },
      revenueSeries: money ? dailySeries(rows.map((r) => ({ date: r.date, v: r.rev })), 14) : null,
      popular,
      recent: [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8),
      tables: { occupied: tables.filter((t) => t.status === 'occupied').length, total: tables.length },
    }
  },

  async getReport(restaurantId, range) {
    await wait()
    access(restaurantId, 'analytics.view')
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90
    const fromMs = Date.now() - (days - 1) * DAY
    const from = dayKey(new Date(fromMs).toISOString())
    const rows = dayRows(db(), restaurantId).filter((r) => r.date >= from)
    const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + f(r), 0)
    const done = sum((r) => r.done)
    const revenue = sum((r) => r.rev)
    const units = unitsByProduct(restaurantId, new Date(fromMs).toISOString())
    const products = db().products.filter((p) => p.restaurant_id === restaurantId)
    const price = new Map<string, number>()
    for (const i of db().order_items) if (i.restaurant_id === restaurantId) price.set(i.product_id, i.unit_price)
    return {
      revenueSeries: dailySeries(rows.map((r) => ({ date: r.date, v: r.rev })), days),
      ordersSeries: dailySeries(rows.map((r) => ({ date: r.date, v: r.n })), days),
      orders: sum((r) => r.n), revenue, averageOrder: done ? Math.round(revenue / done) : 0,
      topDishes: products.filter((p) => units.has(p.id)).map((p) => ({ id: p.id, name: p.name, units: units.get(p.id)!, revenue: units.get(p.id)! * (price.get(p.id) ?? p.price) }))
        .sort((a, b) => b.units - a.units).slice(0, 8),
      typeSplit: { dine_in: { orders: sum((r) => r.dineDone), revenue: sum((r) => r.dineRev) }, delivery: { orders: sum((r) => r.delDone), revenue: sum((r) => r.delRev) } },
    }
  },

  async listCustomers(restaurantId) {
    await wait()
    access(restaurantId, 'customers.view')
    return db().customers.filter((c) => c.restaurant_id === restaurantId)
  },

  async getCustomer(restaurantId, customerId) {
    await wait(150)
    access(restaurantId, 'customers.view')
    const c = db().customers.find((x) => x.id === customerId && x.restaurant_id === restaurantId)
    if (!c) throw new RuleError('not_found')
    const orders = db().orders.filter((o) => o.restaurant_id === restaurantId && o.customer_phone === c.phone && o.status !== 'cancelled')
      .sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30)
    return { customer: c, orders }
  },

  async listStaff(restaurantId) {
    await wait()
    const x = access(restaurantId, 'staff.manage')
    const d = db()
    const rows: AdminListItem[] = []
    for (const m of d.members.filter((y) => y.restaurant_id === restaurantId)) {
      const p = d.profiles.find((y) => y.id === m.user_id)
      if (!p) continue
      rows.push({
        ...p, role: m.role, restaurant_name: x.restaurant.name, restaurant_id: restaurantId, member_id: m.id,
        permissions: effectivePermissions(m.role, d.overrides.filter((o) => o.user_id === p.id && o.restaurant_id === restaurantId)),
      })
    }
    return rows.sort((a, b) => a.full_name.localeCompare(b.full_name))
  },

  async listPromotions(restaurantId) {
    await wait(120)
    access(restaurantId, 'promotions.manage')
    return db().promotions.filter((p) => p.restaurant_id === restaurantId).sort((a, b) => b.created_at.localeCompare(a.created_at))
  },

  async createPromotion(restaurantId, input) {
    await wait()
    const x = access(restaurantId, 'promotions.manage')
    const v = validate(() => promotionSchema(id).parse(input))
    const now = nowIso()
    const p: Promotion = { ...v, id: uid(), restaurant_id: restaurantId, created_at: now, updated_at: now }
    state().setDb((s) => ({ ...s, promotions: [p, ...s.promotions], activity: [logOf(x, 'promotion.created', 'promotion', p.id, { name: p.title }), ...s.activity] }))
    return p
  },

  async updatePromotion(restaurantId, promoId, patch) {
    await wait(150)
    const x = access(restaurantId, 'promotions.manage')
    const cur = db().promotions.find((p) => p.id === promoId && p.restaurant_id === restaurantId)
    if (!cur) throw new RuleError('not_found')
    const v = validate(() => promotionSchema(id).parse({ ...cur, ...patch })) // zod drops id/restaurant_id/timestamps
    const next: Promotion = { ...cur, ...v, updated_at: nowIso() }
    state().setDb((s) => ({
      ...s, promotions: s.promotions.map((p) => (p.id === promoId ? next : p)),
      activity: [logOf(x, 'promotion.updated', 'promotion', promoId, { name: next.title, fields: Object.keys(patch) }), ...s.activity],
    }))
    return next
  },

  // Orders keep the discount they were created with.
  async deletePromotion(restaurantId, promoId) {
    await wait()
    const x = access(restaurantId, 'promotions.manage')
    const cur = db().promotions.find((p) => p.id === promoId && p.restaurant_id === restaurantId)
    if (!cur) throw new RuleError('not_found')
    state().setDb((s) => ({
      ...s, promotions: s.promotions.filter((p) => p.id !== promoId),
      activity: [logOf(x, 'promotion.deleted', 'promotion', promoId, { name: cur.title }), ...s.activity],
    }))
  },
}
