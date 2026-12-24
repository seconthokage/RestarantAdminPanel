// The 12 security scenarios from docs/PROMPT.md (phase 7) plus the main flows, against the real SQL.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb, type Session } from './harness'

type T = Awaited<ReturnType<typeof createTestDb>>
const WEBP = 'data:image/webp;base64,UklGRhoAAABXRUJQ'
const guest: Session = { sub: null }
const ALWAYS_OPEN = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, { open: '00:00', close: '23:59', closed: false }]))
const tokenOf = (url: string) => new URL(url).searchParams.get('token')!
const forbidden = { code: 'forbidden' }
const rule = (code: string) => ({ code })

let t: T
const s = {} as Record<'root' | 'admin' | 'ownerA' | 'ownerB' | 'manager' | 'waiter' | 'kitchen' | 'stranger', Session>
let A: string, B: string
let dishA: string, dishB: string, catA: string, catB: string, tableA: string, tableB: string
const c = (x: Session) => t.client(x)

async function join(inviter: Session, email: string, name: string, role: 'platform_admin' | 'restaurant_owner' | 'restaurant_manager' | 'waiter' | 'kitchen_staff', restaurantId: string | null, permissions: string[]) {
  const { inviteUrl } = await c(inviter).api.inviteAdministrator({ email, role, restaurantId, permissions })
  const me: Session = { sub: await t.addUser(email, name) }
  expect(await c(me).api.acceptInvitation({ token: tokenOf(inviteUrl), fullName: name, password: 'Parol12345' })).toBe('accepted')
  return me
}
async function openRestaurant(name: string, email: string) {
  await t.client(guest, email).api.submitApplication({ restaurant_name: name, owner_name: 'Ega Bir', email, phone: '+998901112233', city: 'Toshkent', address: 'Amir Temur 1', category: 'Milliy', message: '' })
  const { items } = await c(s.root).api.listApplications({ status: 'pending', search: email })
  const { restaurant: r } = await c(s.root).api.approveApplication(items[0].id)
  const inv = (await c(s.root).api.listInvitations({ search: email })).items[0]
  const { inviteUrl } = await c(s.root).api.resendInvitation(inv.id)
  const owner: Session = { sub: await t.addUser(email, 'Ega Bir') }
  await c(owner).api.acceptInvitation({ token: tokenOf(inviteUrl), fullName: `Ega ${name}`, password: 'Parol12345' })
  await c(owner).restaurantApi.updateRestaurant(r.id, { opening_hours: ALWAYS_OPEN as never })
  const cat = await c(owner).restaurantApi.createCategory(r.id, { name: 'Taomlar', is_active: true })
  const dish = await c(owner).restaurantApi.createProduct(r.id, { category_id: cat.id, name: 'Osh', description: '', price: 40_000, image_url: null, is_available: true, is_popular: true })
  const table = await c(owner).ordersApi.createTable(r.id, { name: 'Stol 1', capacity: 4 })
  return { id: r.id, slug: r.slug, owner, cat: cat.id, dish: dish.id, table: table.id }
}

beforeAll(async () => {
  t = await createTestDb()
  s.root = { sub: await t.addUser('root@nexora.uz', 'Bosh Admin') }
  await t.db.query(`select private.bootstrap_super_admin('root@nexora.uz')`)
  const a = await openRestaurant('Bella Restaurant', 'a@x.uz')
  const b = await openRestaurant("Oʻzbek Taomlari", 'b@x.uz')
  expect([a.slug, b.slug]).toEqual(['bella-restaurant', 'ozbek-taomlari'])
  ;[A, dishA, catA, tableA, s.ownerA] = [a.id, a.dish, a.cat, a.table, a.owner]
  ;[B, dishB, catB, tableB, s.ownerB] = [b.id, b.dish, b.cat, b.table, b.owner]
  await t.db.query(`update public.restaurants set plan_id = (select id from public.subscription_plans where code = 'pro')`)
  s.admin = await join(s.root, 'admin@nexora.uz', 'Cheklangan Admin', 'platform_admin', null, ['restaurants.view', 'admins.view', 'admins.invite'])
  s.manager = await join(s.ownerA, 'manager@x.uz', 'Menejer', 'restaurant_manager', A, ['staff.manage', 'menu.manage'])
  s.waiter = await join(s.ownerA, 'waiter@x.uz', 'Ofitsiant', 'waiter', A, ['orders.view', 'orders.manage', 'tables.view'])
  s.kitchen = await join(s.ownerA, 'kitchen@x.uz', 'Oshpaz', 'kitchen_staff', A, ['kitchen.view', 'kitchen.update'])
  s.stranger = { sub: await t.addUser('stranger@x.uz', 'Begona', true, { platform_role: 'super_admin', role: 'super_admin' }) }
}, 120_000)
afterAll(() => t.db.close())

const dineIn = (qty = 2) => ({ slug: 'bella-restaurant', type: 'dine_in' as const, tableId: tableA, items: [{ productId: dishA, quantity: qty }], customer: {} })
const order = (ip = crypto.randomUUID()) => t.client(guest, ip).publicApi.createOrder(dineIn())

describe('the 12 required security scenarios', () => {
  it('1. restaurant A cannot read the orders of restaurant B', async () => {
    const { orderId } = await t.client(guest, 'b1').publicApi.createOrder({ ...dineIn(), slug: 'ozbek-taomlari', tableId: tableB, items: [{ productId: dishB, quantity: 1 }] })
    await expect(c(s.ownerA).ordersApi.listOrders(B, {})).rejects.toMatchObject(forbidden)
    await expect(c(s.ownerA).ordersApi.getOrder(A, orderId)).rejects.toMatchObject(rule('not_found'))
    await expect(c(s.ownerA).ordersApi.updateOrderStatus(A, orderId, 'accepted')).rejects.toMatchObject(rule('not_found'))
    expect(await t.as(s.ownerA, 'select id from public.orders where restaurant_id = $1', [B])).toEqual([])
    expect(await t.as(s.ownerB, 'select id from public.orders where restaurant_id = $1', [B])).toHaveLength(1)
  })
  it('2. restaurant A cannot change the menu of restaurant B', async () => {
    const r = c(s.ownerA).restaurantApi
    await expect(r.updateProduct(B, dishB, { price: 1 })).rejects.toMatchObject(forbidden)
    await expect(r.updateProduct(A, dishB, { price: 1 })).rejects.toMatchObject(rule('not_found'))
    await expect(r.deleteProduct(A, dishB)).rejects.toMatchObject(rule('not_found'))
    await expect(r.updateProduct(A, dishA, { category_id: catB })).rejects.toMatchObject(rule('invalid_input'))
    await expect(r.deleteCategory(A, catA, catB)).rejects.toMatchObject(rule('not_found'))
    await expect(r.updateRestaurant(B, { name: 'Hacked' })).rejects.toMatchObject(forbidden)
  })
  it('3. a waiter cannot reach the super admin panel', async () => {
    const { api } = c(s.waiter)
    for (const f of [() => api.getOverview(), () => api.listRestaurants({}), () => api.listUsers({}), () => api.listAdmins({}), () => api.listActivity({}), () => api.getSettings(), () => api.suspendRestaurant(B, 'sabab bor')])
      await expect(f()).rejects.toMatchObject(forbidden)
  })
  it('4. kitchen staff cannot change subscriptions', async () => {
    const [plan] = await c(s.root).api.listPlans()
    await expect(c(s.kitchen).api.savePlan({ ...plan, price_monthly: 0 })).rejects.toMatchObject(forbidden)
    await expect(c(s.kitchen).api.listSubscriptions({})).rejects.toMatchObject(forbidden)
  })
  it('5. a platform admin cannot create a super admin, or even another platform admin', async () => {
    const inv = (role: string) => c(s.admin).api.inviteAdministrator({ email: `${role}@evil.uz`, role: role as never, restaurantId: null, permissions: [] })
    await expect(inv('super_admin')).rejects.toMatchObject(rule('invalid_input'))
    await expect(inv('platform_admin')).rejects.toMatchObject(forbidden)
    await expect(t.db.query(`select private.bootstrap_super_admin('admin@nexora.uz')`)).rejects.toThrow('already exists')
  })
  it('6. restaurant users cannot raise their own or others\' permissions', async () => {
    const own = s.manager.sub!
    await expect(c(s.manager).api.updateAdministratorPermissions(own, A, ['settings.manage'])).rejects.toMatchObject(forbidden)
    await expect(c(s.manager).api.updateAdministratorPermissions(s.waiter.sub!, A, ['analytics.view'])).rejects.toMatchObject(forbidden)
    await expect(c(s.manager).api.inviteAdministrator({ email: 'x@x.uz', role: 'restaurant_manager', restaurantId: A, permissions: [] })).rejects.toMatchObject(forbidden)
    await expect(c(s.manager).api.inviteAdministrator({ email: 'x@x.uz', role: 'waiter', restaurantId: A, permissions: ['settings.manage'] })).rejects.toMatchObject(forbidden)
    await expect(c(s.manager).api.suspendAdministrator(s.ownerA.sub!, 'sabab bor')).rejects.toMatchObject(forbidden)
    await expect(c(s.ownerA).api.inviteAdministrator({ email: 'x@x.uz', role: 'waiter', restaurantId: B, permissions: [] })).rejects.toMatchObject(forbidden)
    await expect(c(s.ownerA).api.updateAdministratorPermissions(s.ownerB.sub!, B, [])).rejects.toMatchObject(forbidden)
  })
  it('7. a suspended account loses access at once', async () => {
    const me = await join(s.ownerA, 'temp@x.uz', 'Vaqtinchalik', 'waiter', A, ['orders.view'])
    await order()
    expect((await t.as(me, 'select id from public.orders')).length).toBeGreaterThan(0)
    await c(s.ownerA).api.suspendAdministrator(me.sub!, 'ishdan ketdi')
    await expect(c(me).ordersApi.listOrders(A, {})).rejects.toMatchObject(forbidden)
    await expect(c(me).api.getMyPermissions()).rejects.toMatchObject(forbidden)
    expect(await t.as(me, 'select id from public.orders')).toEqual([])
    await c(s.ownerA).api.reactivateAdministrator(me.sub!)
    expect((await c(me).ordersApi.listOrders(A, {})).total).toBeGreaterThan(0)
  })
  it('8. storage is isolated per restaurant', async () => {
    const own = c(s.ownerA).restaurantApi
    const url = await own.uploadImage(A, `restaurants/${A}/logo.webp`, WEBP)
    expect((await own.updateRestaurant(A, { logo_url: url })).logo_url).toBe(url)
    expect((await t.client(guest).publicApi.getRestaurantBySlug('bella-restaurant')).restaurant.logo_url).toBe(url)
    for (const p of [`restaurants/${B}/logo.webp`, `restaurants/${A}/../${B}/logo.webp`, 'platform/logo.webp', `restaurants/${A}/evil.html`])
      await expect(own.uploadImage(A, p, WEBP)).rejects.toMatchObject(forbidden)
    await expect(c(s.waiter).restaurantApi.uploadImage(A, `restaurants/${A}/logo.webp`, WEBP)).rejects.toMatchObject(forbidden)
    await expect(c(s.manager).restaurantApi.uploadImage(A, `restaurants/${A}/cover.webp`, WEBP)).rejects.toMatchObject(forbidden) // menu.manage only
    await c(s.manager).restaurantApi.uploadImage(A, `restaurants/${A}/products/abcd-1234.webp`, WEBP)
    await c(s.ownerB).restaurantApi.deleteImage(B, `restaurants/${A}/logo.webp`).then(() => expect.unreachable(), (e) => expect(e).toMatchObject(forbidden))
    expect((await t.db.query(`select 1 from storage.objects where name = $1`, [`restaurants/${A}/logo.webp`])).rows).toHaveLength(1)
    for (const bad of ['https://evil.example/x.webp', url.replaceAll(A, B)])
      await expect(own.updateRestaurant(A, { logo_url: bad })).rejects.toMatchObject(rule('invalid_input'))
    await expect(t.as(guest, `insert into storage.objects (bucket_id, name) values ('media', $1)`, [`restaurants/${A}/cover.webp`])).rejects.toThrow('row-level security')
  })
  it('9. guests only see their own order, with its secret token', async () => {
    const one = await order(), two = await order()
    const g = t.client(guest).publicApi
    expect((await g.trackOrder(one.orderId, one.trackingToken)).number).toBe(one.number)
    await expect(g.trackOrder(one.orderId, two.trackingToken)).rejects.toMatchObject(rule('tracking_invalid'))
    await expect(g.trackOrder(crypto.randomUUID(), one.trackingToken)).rejects.toMatchObject(rule('tracking_invalid'))
    await expect(t.as(guest, 'select * from public.orders')).rejects.toThrow('permission denied')
    await expect(t.as(s.ownerA, 'select tracking_hash from public.orders')).rejects.toThrow('permission denied')
    expect(JSON.stringify(await c(s.ownerA).ordersApi.getOrder(A, one.orderId))).not.toContain('tracking')
  })
  it('10. a modified browser request cannot bypass authorization', async () => {
    const { rows } = await t.db.query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public'`)
    expect(rows.length).toBeGreaterThan(20)
    for (const { tablename } of rows) for (const who of [guest, s.stranger, s.ownerA, s.root]) {
      await expect(t.as(who, `delete from public.${tablename}`), tablename).rejects.toThrow('permission denied')
      await expect(t.as(who, `insert into public.${tablename} default values`), tablename).rejects.toThrow('permission denied')
    }
    await expect(t.as(s.stranger, `update public.profiles set platform_role = 'super_admin'`)).rejects.toThrow('permission denied')
    expect((await c(s.stranger).api.getMyPermissions()).platformRole).toBe('customer') // forged sign-up metadata was ignored
    // Every API function refuses a signed-in user without any role, and guests cannot even call the non-public ones.
    const fns = (await t.db.query<{ n: string }>(`select proname n from pg_proc where pronamespace = 'public'::regnamespace and pg_get_function_identity_arguments(oid) = 'p jsonb'`)).rows.map((x) => x.n)
    expect(fns.length).toBeGreaterThan(50)
    const open = new Set(['my_permissions', 'invitable_restaurants', 'invite_accept', 'invite_change'])
    for (const f of fns.filter((x) => !x.startsWith('public_'))) {
      const p = JSON.stringify({ restaurantId: A, id: B, userId: s.ownerA.sub, next: 'accepted', action: 'suspend', patch: { name: 'x' }, input: { role: 'waiter', restaurantId: A, email: 'q@q.uz', name: 'xx' } })
      await expect(t.as(guest, `select public.${f}($1::jsonb)`, [p]), f).rejects.toThrow('permission denied')
      if (!open.has(f) && f !== 'admin_remove_member') await expect(t.as(s.stranger, `select public.${f}($1::jsonb)`, [p]), f).rejects.toThrow('forbidden')
    }
    for (const call of [`private.fail('x')`, `private.log('a','b','c',null)`, `private.bootstrap_super_admin('stranger@x.uz')`, `private.find_invite('x')`])
      await expect(t.as(s.stranger, `select ${call}`), call).rejects.toThrow('permission denied')
    // A forged price, total or discount is ignored.
    const o = await t.client(guest, 'forge').publicApi.createOrder({ ...dineIn(1), items: [{ productId: dishA, quantity: 1, price: 1, unit_price: 1 } as never], total: 1, discount: 39_999 } as never)
    expect((await t.client(guest).publicApi.trackOrder(o.orderId, o.trackingToken)).total).toBe(40_000)
  })
  it('11. used, revoked, replaced and foreign invitations do not work', async () => {
    const { api } = c(s.ownerA)
    const mk = (email: string) => api.inviteAdministrator({ email, role: 'waiter', restaurantId: A, permissions: ['orders.view'] })
    const accept = (who: Session, url: string) => c(who).api.acceptInvitation({ token: tokenOf(url), fullName: 'Yangi Xodim', password: 'Parol12345' })
    const a = await mk('inv1@x.uz')
    await expect(mk('inv1@x.uz')).rejects.toMatchObject(rule('duplicate_invitation'))
    await expect(accept(s.stranger, a.inviteUrl)).rejects.toMatchObject(rule('invite_email_mismatch')) // stolen link
    const unconfirmed: Session = { sub: await t.addUser('inv1@x.uz', 'Tasdiqlanmagan', false) }
    await expect(accept(unconfirmed, a.inviteUrl)).rejects.toMatchObject(rule('invite_email_mismatch'))
    const again = await api.resendInvitation(a.invitation.id)
    await expect(t.client(guest).api.getInvitationByToken(tokenOf(a.inviteUrl))).rejects.toMatchObject({ reason: 'not_found' })
    await t.db.query(`update auth.users set email_confirmed_at = now() where email = 'inv1@x.uz'`)
    await accept(unconfirmed, again.inviteUrl)
    await expect(accept(unconfirmed, again.inviteUrl)).rejects.toMatchObject({ reason: 'used' })
    const r = await mk('inv2@x.uz')
    await api.revokeInvitation(r.invitation.id)
    const two: Session = { sub: await t.addUser('inv2@x.uz', 'Ikki') }
    await expect(accept(two, r.inviteUrl)).rejects.toMatchObject({ reason: 'revoked' })
    const e = await mk('inv3@x.uz')
    await t.db.query(`update public.administrator_invitations set expires_at = now() - interval '1 minute' where id = $1`, [e.invitation.id])
    await expect(t.client(guest).api.getInvitationByToken(tokenOf(e.inviteUrl))).rejects.toMatchObject({ reason: 'expired' })
    await expect(t.as(s.ownerA, 'select token_hash from public.administrator_invitations')).rejects.toThrow('permission denied')
  })
  it('12. a QR code cannot point at another restaurant\'s table', async () => {
    const g = t.client(guest, 'qr').publicApi
    expect((await g.resolveTable('bella-restaurant', tableA)).name).toBe('Stol 1')
    for (const id of [tableB, 'xato', crypto.randomUUID()]) {
      await expect(g.resolveTable('bella-restaurant', id)).rejects.toMatchObject(rule('table_invalid'))
      await expect(g.createOrder({ ...dineIn(), tableId: id })).rejects.toMatchObject(rule('table_invalid'))
    }
    await expect(g.createOrder({ ...dineIn(), items: [{ productId: dishB, quantity: 1 }] })).rejects.toMatchObject(rule('product_invalid'))
  })
})

describe('more protections', () => {
  it('a user with MFA needs the second factor', async () => {
    const me = await join(s.ownerA, 'mfa@x.uz', 'Ikki Bosqich', 'waiter', A, ['orders.view'])
    await t.db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [me.sub])
    await expect(c(me).ordersApi.listOrders(A, {})).rejects.toMatchObject({ message: 'mfa_required' })
    expect(await t.as(me, 'select id from public.orders')).toEqual([])
    expect((await c({ ...me, aal: 'aal2' }).ordersApi.listOrders(A, {})).total).toBeGreaterThan(0)
  })
  it('a suspended restaurant is closed for guests and staff', async () => {
    await c(s.root).api.suspendRestaurant(B, 'qoidabuzarlik')
    await expect(t.client(guest).publicApi.getRestaurantBySlug('ozbek-taomlari')).rejects.toMatchObject(rule('restaurant_not_found'))
    await expect(c(s.ownerB).restaurantApi.listProducts(B)).rejects.toMatchObject(forbidden)
    await c(s.root).api.reactivateRestaurant(B)
    expect(await c(s.ownerB).restaurantApi.listProducts(B)).toHaveLength(1)
  })
  it('orders are rate limited per address', async () => {
    const g = t.client(guest, 'flood').publicApi
    for (let i = 0; i < 20; i++) await g.createOrder(dineIn(1))
    await expect(g.createOrder(dineIn(1))).rejects.toMatchObject(rule('rate_limited'))
  })
  it('the last owner cannot be removed and plan limits hold', async () => {
    const owner = (await c(s.ownerB).restaurantApi.listStaff(B))[0]
    await expect(c(s.root).api.removeRestaurantMembership(owner.member_id!)).rejects.toMatchObject(rule('last_owner'))
    await t.db.query(`update public.subscription_plans set max_products = 1, max_employees = 0 where code = 'starter'`)
    await t.db.query(`update public.restaurants set plan_id = (select id from public.subscription_plans where code = 'starter') where id = $1`, [B])
    await expect(c(s.ownerB).restaurantApi.createProduct(B, { category_id: catB, name: 'Yana', description: '', price: 1, image_url: null, is_available: true, is_popular: false })).rejects.toMatchObject(rule('plan_limit'))
    await expect(c(s.ownerB).api.inviteAdministrator({ email: 'lim@x.uz', role: 'waiter', restaurantId: B, permissions: [] })).rejects.toMatchObject(rule('plan_limit'))
  })
})

describe('business flows', () => {
  it('order lifecycle: permissions per step, table, payment, customer, realtime ping', async () => {
    const table = await c(s.ownerA).ordersApi.createTable(A, { name: 'Stol 9', capacity: 2 })
    const g = await t.client(guest, 'life').publicApi.createOrder({ ...dineIn(), tableId: table.id, customer: { name: 'Vali', phone: '+998909998877' } })
    const st = async () => (await c(s.ownerA).ordersApi.listTables(A)).find((x) => x.id === table.id)!
    expect(await st()).toMatchObject({ status: 'occupied', active_order: { id: g.orderId } })
    const set = (who: Session, next: never | string, why?: string) => c(who).ordersApi.updateOrderStatus(A, g.orderId, next as never, why)
    await expect(set(s.kitchen, 'accepted')).rejects.toMatchObject(forbidden)
    await expect(set(s.waiter, 'ready')).rejects.toMatchObject(forbidden)
    await expect(set(s.waiter, 'completed')).rejects.toMatchObject(rule('invalid_transition'))
    await set(s.waiter, 'accepted')
    await set(s.kitchen, 'preparing')
    await expect(set(s.waiter, 'cancelled')).rejects.toMatchObject(rule('reason_required'))
    await expect(c(s.ownerA).ordersApi.deleteTable(A, table.id)).rejects.toMatchObject(rule('table_has_orders'))
    await set(s.kitchen, 'ready')
    await set(s.waiter, 'served')
    const done = await set(s.waiter, 'completed')
    expect(done.status_history.map((h) => h.status)).toEqual(['new', 'accepted', 'preparing', 'ready', 'served', 'completed'])
    expect((await st()).status).toBe('cleaning')
    expect((await c(s.ownerA).restaurantApi.listCustomers(A)).find((x) => x.phone === '+998909998877')).toMatchObject({ orders_count: 1, total_spent: 80_000 })
    expect((await t.db.query<{ status: string }>('select status from public.payments where order_id = $1', [g.orderId])).rows[0].status).toBe('paid')
    expect((await t.db.query('select payload from realtime.sent where topic = $1', [`order:${g.orderId}`])).rows).toEqual(Array(5).fill({ payload: {} }))
    await c(s.ownerA).ordersApi.deleteTable(A, table.id)
    expect((await c(s.ownerA).ordersApi.getOrder(A, g.orderId)).table_id).toBeNull()
  })
  it('promotion: best running discount, delivery rules', async () => {
    const r = c(s.ownerA).restaurantApi
    const base = { title: 'Chegirma', description: '', min_order: 0, order_type: 'delivery' as const, starts_at: new Date(Date.now() - 1000).toISOString(), ends_at: null, is_active: true }
    const p = await r.createPromotion(A, { ...base, discount_percent: 15 })
    await r.createPromotion(A, { ...base, discount_percent: 50, starts_at: new Date(Date.now() + 1e7).toISOString() })
    const g = t.client(guest, 'promo').publicApi
    expect((await g.getRestaurantBySlug('bella-restaurant')).promotions.map((x) => x.id)).toEqual([p.id])
    const input = { slug: 'bella-restaurant', type: 'delivery' as const, tableId: null, items: [{ productId: dishA, quantity: 2 }], customer: { name: 'Vali', phone: '+998901234567', address: 'Chilonzor 5' } }
    const o = await g.createOrder(input)
    expect(await g.trackOrder(o.orderId, o.trackingToken)).toMatchObject({ subtotal: 80_000, discount: 12_000, delivery_fee: 15_000, total: 83_000 })
    await expect(g.createOrder({ ...input, items: [{ productId: dishA, quantity: 1 }] })).rejects.toMatchObject(rule('below_min_order'))
    await expect(c(s.waiter).restaurantApi.listPromotions(A)).rejects.toMatchObject(forbidden)
    await expect(c(s.ownerB).restaurantApi.updatePromotion(B, p.id, { discount_percent: 90 })).rejects.toMatchObject(rule('not_found'))
    await r.deletePromotion(A, p.id)
  })
  it('validation errors arrive as rule codes', async () => {
    const r = c(s.ownerA).restaurantApi
    await expect(r.createCategory(A, { name: 'TAOMLAR', is_active: true })).rejects.toMatchObject(rule('duplicate_name'))
    await expect(r.updateRestaurant(A, { slug: 'ozbek-taomlari' })).rejects.toMatchObject(rule('slug_taken'))
    for (const patch of [{ slug: 'A B' }, { primary_color: 'red' }, { delivery: { enabled: true } }, { social_links: { telegram: 'javascript:alert(1)' } }, { status: 'active' }, { opening_hours: {} }])
      await expect(r.updateRestaurant(A, patch as never), JSON.stringify(patch)).rejects.toMatchObject(rule('invalid_input'))
    await expect(r.updateProduct(A, dishA, { price: 1.5 })).rejects.toMatchObject(rule('invalid_input'))
  })
  it('every read used by the panels returns the agreed shape', async () => {
    const { api, restaurantApi: r, ordersApi: o } = c(s.root)
    const ov = await api.getOverview()
    expect(ov).toMatchObject({ restaurants: { total: 2, active: 2 }, pendingApplications: 0 })
    expect([ov.restaurantGrowth.length, ov.ordersMonthly.length]).toEqual([12, 12])
    for (const sort of ['name', 'created_at', 'orders'] as const) for (const dir of ['asc', 'desc'] as const) expect((await api.listRestaurants({ sort, dir })).items).toHaveLength(2)
    expect((await api.listRestaurants({ sort: 'name', dir: 'desc' })).items[0].slug).toBe('ozbek-taomlari')
    const d = await api.getRestaurant(A)
    expect(d).toMatchObject({ plan_code: 'pro', owner_name: 'Ega Bella Restaurant', orders_count: 1, subscription: { status: 'trialing' } })
    expect([d.ordersSeries30d.length, d.members.length > 3]).toEqual([30, true])
    await t.db.query(`update public.subscriptions set status = 'active', plan_id = (select id from public.subscription_plans where code = 'pro')`)
    for (const range of ['30d', '90d', '12m'] as const) {
      expect(await api.getRevenueSeries(range)).toHaveLength(range === '30d' ? 30 : range === '90d' ? 90 : 12)
      expect((await api.getGmvSeries(range)).at(-1)!.value).toBe(80_000)
      expect((await api.getPlatformAnalytics(range)).topRestaurants[0]).toMatchObject({ restaurant_id: A, orders: 1, revenue: 80_000 })
      expect(await api.getRevenueSummary(range)).toMatchObject({ mrr: 998_000, paying: 2, arpu: 499_000 })
    }
    expect((await api.listUsers({ search: 'root' })).items[0]).toMatchObject({ platform_role: 'super_admin' })
    expect((await api.listAdmins({ role: 'waiter' })).items[0].permissions.length).toBeGreaterThan(0)
    expect((await api.listActivity({ action: 'order.created', period: 'today' })).total).toBeGreaterThan(5)
    expect((await api.listAdminActivity(s.ownerA.sub!)).total).toBeGreaterThan(0)
    expect(await api.listNotifications()).toHaveLength(2)
    await api.markAllNotificationsRead()
    expect((await api.listNotifications()).every((n) => n.read_at)).toBe(true)
    expect((await api.updateSettings({ platform_name: 'NEXORA 2' })).platform_name).toBe('NEXORA 2')
    expect(await t.client(guest).api.getPublicBranding()).toMatchObject({ name: 'NEXORA 2', logo_url: null })
    expect((await api.listSubscriptions({ search: 'bella' })).items[0]).toMatchObject({ plan_name: 'Pro', price_monthly: 499_000 })
    expect((await c(s.manager).api.listInvitableRestaurants({})).map((x) => x.id)).toEqual([A])
    const dash = await r.getDashboard(A)
    expect(dash).toMatchObject({ today: { completed: 1, revenue: 80_000 }, popular: [{ id: dishA, category_name: 'Taomlar' }] })
    expect(dash.revenueSeries).toHaveLength(14)
    expect((await c(s.waiter).restaurantApi.getDashboard(A)).today.revenue).toBeNull()
    expect(await r.getReport(A, '7d')).toMatchObject({ revenue: 80_000, averageOrder: 80_000, topDishes: [{ id: dishA, units: 2 }], typeSplit: { dine_in: { orders: 1 } } })
    expect((await o.listOrders(A, { status: 'completed', date: 'today', search: '+99890999' })).items[0]).toMatchObject({ items_count: 1, customer_name: 'Vali' })
    const n = await o.getOrderCounts(A)
    expect(n.all).toBe(n.active + n.completed + n.cancelled)
    expect((await c(s.kitchen).ordersApi.listKitchenOrders(A))[0].items[0].name_snapshot).toBe('Osh')
    const cust = (await r.listCustomers(A))[0]
    expect((await r.getCustomer(A, cust.id)).orders).toHaveLength(1)
    const staff = await c(s.waiter).ordersApi.createStaffOrder(A, { type: 'dine_in', tableId: tableA, items: [{ productId: dishA, quantity: 1 }] })
    expect(staff).toMatchObject({ created_by: s.waiter.sub, status: 'new', total: 40_000 })
    const g = t.client(guest).publicApi
    expect((await g.getHome()).featured[0].slug).toBe('bella-restaurant')
    expect((await g.getHome()).popularDishes[0].id).toBe(dishA)
    expect(await g.listRestaurants({ search: 'bella', openNow: true })).toHaveLength(1)
  })
})
