// Administrator / invitation methods of the demo adapter. Every method decides authorization from getActor()
// (fresh from the db), never from UI-supplied values. Secrets (token, hash, password) never reach activity metadata.
import {
  canGrant, canInviteRole, canManageUser, diffFromDefaults, effectivePermissions, hasPlatformPerm, PLATFORM_PERMISSIONS,
  RESTAURANT_PERMISSIONS, ROLE_DEFAULTS, type Actor, type ManageTarget, type StaffRole,
} from '@/features/administrators/permissions'
import { acceptSchema, INVITE_TTL_DAYS, inviteSchema } from '@/features/administrators/schemas'
import type { AdministratorInvitation, Profile, RestaurantMember, UserPermissionOverride } from '@/types/db'
import { ForbiddenError, InvitationInvalid, RuleError } from '../errors'
import type { AdminListItem, InvitationListItem, InvitationStatus, InviteResult, MyPermissions, PlatformApi } from '../types'
import { actorRef, db, getActor, makeLog, paginate, q, requirePlatform, state, uid, wait } from './auth'

const DAY = 86_400_000

function b64url(bytes: Uint8Array) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
async function sha256Hex(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const newToken = () => b64url(crypto.getRandomValues(new Uint8Array(32)))
export const urlFor = (token: string) => `${location.origin}/invite?token=${token}`

const effStatus = (i: AdministratorInvitation): InvitationStatus =>
  i.status === 'pending' && new Date(i.expires_at).getTime() <= Date.now() ? 'expired' : i.status

export function toItem(i: AdministratorInvitation): InvitationListItem {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { token_hash: _omit, ...rest } = i
  return { ...rest, status: effStatus(i), restaurant_name: i.restaurant_id ? db().restaurants.find((r) => r.id === i.restaurant_id)?.name ?? null : null }
}

/** Restaurants whose staff the actor may administer (owner or manager with staff.manage). */
function staffRestaurants(a: Actor) {
  return a.memberships.filter((m) => m.status === 'active' && (m.role === 'restaurant_owner' || a.restaurantPerms[m.restaurant_id]?.includes('staff.manage'))).map((m) => m.restaurant_id)
}

const validate = <T,>(parse: () => T): T => {
  try { return parse() } catch { throw new RuleError('invalid_input') }
}

function replaceOverrides(o: UserPermissionOverride[], userId: string, restaurantId: string | null, role: StaffRole, desired: string[]) {
  const diff = diffFromDefaults(role, desired)
  const kept = o.filter((x) => !(x.user_id === userId && x.restaurant_id === restaurantId))
  return [
    ...kept,
    ...diff.grants.map((permission): UserPermissionOverride => ({ id: uid(), user_id: userId, restaurant_id: restaurantId, permission, effect: 'grant' })),
    ...diff.revokes.map((permission): UserPermissionOverride => ({ id: uid(), user_id: userId, restaurant_id: restaurantId, permission, effect: 'revoke' })),
  ]
}

function targetsOf(userId: string): { profile: Profile; targets: ManageTarget[] } {
  const d = db()
  const profile = d.profiles.find((p) => p.id === userId)
  if (!profile) throw new RuleError('not_found')
  const targets: ManageTarget[] = []
  if (profile.platform_role === 'super_admin' || profile.platform_role === 'platform_admin') targets.push({ id: userId, role: profile.platform_role, restaurantId: null })
  for (const m of d.members) if (m.user_id === userId && m.status !== 'suspended') targets.push({ id: userId, role: m.role, restaurantId: m.restaurant_id })
  return { profile, targets }
}

function assertCanManageAll(a: Actor, userId: string) {
  const { profile, targets } = targetsOf(userId)
  if (!targets.length || !targets.every((t) => canManageUser(a, t))) throw new ForbiddenError('manage_user')
  return profile
}

export async function issue(inv: AdministratorInvitation): Promise<{ inv: AdministratorInvitation; token: string }> {
  const token = newToken()
  return { inv: { ...inv, token_hash: await sha256Hex(token), expires_at: new Date(Date.now() + INVITE_TTL_DAYS * DAY).toISOString() }, token }
}

async function findByToken(token: string): Promise<AdministratorInvitation> {
  const hash = await sha256Hex(token)
  const inv = db().invitations.find((i) => i.token_hash === hash)
  if (!inv) throw new InvitationInvalid('not_found')
  const st = effStatus(inv)
  if (st === 'accepted') throw new InvitationInvalid('used')
  if (st === 'revoked') throw new InvitationInvalid('revoked')
  if (st === 'expired') throw new InvitationInvalid('expired')
  return inv
}

export const adminMethods: Pick<PlatformApi,
  'listAdmins' | 'inviteAdministrator' | 'listInvitations' | 'revokeInvitation' | 'resendInvitation' | 'getInvitationByToken' | 'acceptInvitation'
  | 'suspendAdministrator' | 'reactivateAdministrator' | 'updateAdministratorPermissions' | 'removeRestaurantMembership' | 'listAdminActivity' | 'getMyPermissions' | 'listInvitableRestaurants'> = {
  async listAdmins({ search, role = 'all', status = 'all', page, pageSize }) {
    await wait()
    requirePlatform('admins.view')
    const d = db()
    const s = q(search)
    const rows: AdminListItem[] = []
    for (const p of d.profiles) {
      const mine = d.overrides.filter((o) => o.user_id === p.id)
      if (p.platform_role === 'super_admin' || p.platform_role === 'platform_admin') {
        rows.push({ ...p, role: p.platform_role, restaurant_name: null, restaurant_id: null, member_id: null, permissions: effectivePermissions(p.platform_role, mine.filter((o) => o.restaurant_id === null)) })
      }
      for (const m of d.members) {
        if (m.user_id !== p.id) continue
        rows.push({
          ...p, role: m.role, restaurant_name: d.restaurants.find((r) => r.id === m.restaurant_id)?.name ?? null, restaurant_id: m.restaurant_id, member_id: m.id,
          permissions: effectivePermissions(m.role, mine.filter((o) => o.restaurant_id === m.restaurant_id)),
        })
      }
    }
    const items = rows
      .filter((p) => (role === 'all' || p.role === role) && (status === 'all' || p.status === status) && (!s || p.full_name.toLowerCase().includes(s) || p.email.toLowerCase().includes(s)))
      .sort((a, b) => a.full_name.localeCompare(b.full_name))
    return paginate(items, page, pageSize)
  },

  async inviteAdministrator(input) {
    await wait()
    const a = getActor()
    const v = validate(() => inviteSchema((c) => c).parse(input))
    if (!canInviteRole(a, v.role, v.restaurantId)) throw new ForbiddenError('invite_role')
    const d = db()
    if (v.role !== 'platform_admin') {
      const r = d.restaurants.find((x) => x.id === v.restaurantId)
      if (!r || r.status !== 'active') throw new RuleError('restaurant_not_active')
    }
    const perms = [...new Set(v.permissions)]
    const extras = perms.filter((p) => !(ROLE_DEFAULTS[v.role] as readonly string[]).includes(p))
    if (!canGrant(a, extras, v.restaurantId, v.role)) throw new ForbiddenError('grant')
    const existing = d.profiles.find((p) => p.email.toLowerCase() === v.email && p.status !== 'suspended')
    if (existing) {
      const holds = v.role === 'platform_admin'
        ? existing.platform_role === 'platform_admin' || existing.platform_role === 'super_admin'
        : d.members.some((m) => m.user_id === existing.id && m.restaurant_id === v.restaurantId && m.role === v.role)
      if (holds) throw new RuleError('already_admin')
    }
    if (d.invitations.some((i) => i.email === v.email && i.role === v.role && i.restaurant_id === v.restaurantId && effStatus(i) === 'pending')) throw new RuleError('duplicate_invitation')
    const base: AdministratorInvitation = {
      id: uid(), email: v.email, role: v.role, restaurant_id: v.restaurantId, permissions: perms, token_hash: '', status: 'pending',
      invited_by: a.profile.id, invited_by_name: a.name, expires_at: '', created_at: new Date().toISOString(), accepted_at: null, revoked_at: null,
    }
    const { inv, token } = await issue(base)
    state().setDb((s) => ({
      ...s, invitations: [inv, ...s.invitations],
      activity: [makeLog(actorRef(a), 'admin.invited', 'invitation', inv.id, inv.restaurant_id, { email: inv.email, role: inv.role }), ...s.activity],
    }))
    return { invitation: toItem(inv), inviteUrl: urlFor(token) }
  },

  async listInvitations({ status = 'all', search, page, pageSize }) {
    await wait()
    const a = getActor()
    const scope = hasPlatformPerm(a, 'admins.view') ? null : staffRestaurants(a)
    if (scope && !scope.length) throw new ForbiddenError('invitations_view')
    const s = q(search)
    const items = db().invitations
      .filter((i) => !scope || (i.restaurant_id !== null && scope.includes(i.restaurant_id)))
      .map(toItem)
      .filter((i) => (status === 'all' || i.status === status) && (!s || i.email.includes(s) || i.invited_by_name.toLowerCase().includes(s) || (i.restaurant_name ?? '').toLowerCase().includes(s)))
      .sort((x, y) => y.created_at.localeCompare(x.created_at))
    return paginate(items, page, pageSize)
  },

  async revokeInvitation(id) {
    await wait()
    const a = getActor()
    const inv = db().invitations.find((i) => i.id === id)
    if (!inv) throw new RuleError('not_found')
    if (!canInviteRole(a, inv.role, inv.restaurant_id)) throw new ForbiddenError('invite_role')
    if (effStatus(inv) !== 'pending') throw new RuleError('not_pending')
    const now = new Date().toISOString()
    state().setDb((s) => ({
      ...s,
      invitations: s.invitations.map((i) => (i.id === id ? { ...i, status: 'revoked', revoked_at: now } : i)),
      activity: [makeLog(actorRef(a), 'admin.invitation_revoked', 'invitation', id, inv.restaurant_id, { email: inv.email, role: inv.role }), ...s.activity],
    }))
  },

  async resendInvitation(id): Promise<InviteResult> {
    await wait()
    const a = getActor()
    const cur = db().invitations.find((i) => i.id === id)
    if (!cur) throw new RuleError('not_found')
    if (!canInviteRole(a, cur.role, cur.restaurant_id)) throw new ForbiddenError('invite_role')
    if (effStatus(cur) !== 'pending') throw new RuleError('not_pending')
    const { inv, token } = await issue(cur)
    state().setDb((s) => ({
      ...s,
      invitations: s.invitations.map((i) => (i.id === id ? inv : i)),
      activity: [makeLog(actorRef(a), 'admin.invitation_resent', 'invitation', id, inv.restaurant_id, { email: inv.email, role: inv.role }), ...s.activity],
    }))
    return { invitation: toItem(inv), inviteUrl: urlFor(token) }
  },

  async getInvitationByToken(token) {
    await wait(150)
    const inv = await findByToken(token)
    const r = inv.restaurant_id ? db().restaurants.find((x) => x.id === inv.restaurant_id) : null
    return { email: inv.email, role: inv.role, restaurant_name: r?.name ?? null, expires_at: inv.expires_at, status: 'pending' }
  },

  async acceptInvitation(input) {
    await wait()
    const v = validate(() => acceptSchema((c) => c).parse(input))
    const inv = await findByToken(v.token)
    // The password is validated above and then DROPPED: the demo adapter keeps no credentials.
    // Phase 6: Supabase Auth creates the user (supabase.auth.signUp / admin.createUser) and stores the credential.
    const now = new Date().toISOString()
    const d = db()
    const existing = d.profiles.find((p) => p.email.toLowerCase() === inv.email)
    if (existing?.platform_role === 'super_admin') throw new RuleError('already_admin')
    const platform = inv.role === 'platform_admin'
    const profile: Profile = existing
      ? { ...existing, full_name: v.fullName, status: existing.status === 'suspended' ? 'suspended' : 'active', platform_role: platform ? 'platform_admin' : existing.platform_role }
      : { id: uid(), full_name: v.fullName, email: inv.email, phone: '', avatar_url: null, platform_role: platform ? 'platform_admin' : 'customer', status: 'active', created_at: now, last_sign_in_at: null }
    if (profile.status === 'suspended') throw new RuleError('user_suspended')
    state().setDb((s) => {
      let members = s.members
      if (!platform) {
        const row = members.find((m) => m.user_id === profile.id && m.restaurant_id === inv.restaurant_id)
        const next: RestaurantMember = { id: row?.id ?? uid(), restaurant_id: inv.restaurant_id!, user_id: profile.id, role: inv.role as RestaurantMember['role'], status: 'active', created_at: row?.created_at ?? now }
        members = row ? members.map((m) => (m.id === row.id ? next : m)) : [next, ...members]
      }
      return {
        ...s,
        profiles: existing ? s.profiles.map((p) => (p.id === profile.id ? profile : p)) : [profile, ...s.profiles],
        members,
        overrides: replaceOverrides(s.overrides, profile.id, inv.restaurant_id, inv.role, inv.permissions),
        invitations: s.invitations.map((i) => (i.id === inv.id ? { ...i, status: 'accepted', accepted_at: now } : i)),
        activity: [makeLog({ id: profile.id, name: profile.full_name }, 'admin.invitation_accepted', 'profile', profile.id, inv.restaurant_id, { email: inv.email, role: inv.role }), ...s.activity],
      }
    })
    return 'accepted'
  },

  async suspendAdministrator(userId, reason) {
    await wait()
    const a = getActor()
    const p = assertCanManageAll(a, userId)
    if (reason.trim().length < 5) throw new RuleError('reason_required')
    if (p.status !== 'active') throw new RuleError('not_active')
    state().setDb((s) => ({
      ...s, profiles: s.profiles.map((x) => (x.id === userId ? { ...x, status: 'suspended' } : x)),
      activity: [makeLog(actorRef(a), 'admin.suspended', 'profile', userId, null, { name: p.full_name, reason: reason.trim() }), ...s.activity],
    }))
  },

  async reactivateAdministrator(userId) {
    await wait()
    const a = getActor()
    const p = assertCanManageAll(a, userId)
    if (p.status !== 'suspended') throw new RuleError('not_suspended')
    state().setDb((s) => ({
      ...s, profiles: s.profiles.map((x) => (x.id === userId ? { ...x, status: 'active' } : x)),
      activity: [makeLog(actorRef(a), 'admin.reactivated', 'profile', userId, null, { name: p.full_name }), ...s.activity],
    }))
  },

  async updateAdministratorPermissions(userId, restaurantId, permissions) {
    await wait()
    const a = getActor()
    const d = db()
    const p = d.profiles.find((x) => x.id === userId)
    if (!p) throw new RuleError('not_found')
    let role: StaffRole
    if (restaurantId === null) {
      if (p.platform_role !== 'platform_admin' && p.platform_role !== 'super_admin') throw new RuleError('not_found')
      role = p.platform_role
    } else {
      const m = d.members.find((x) => x.user_id === userId && x.restaurant_id === restaurantId)
      if (!m) throw new RuleError('not_found')
      role = m.role
    }
    if (!canManageUser(a, { id: userId, role, restaurantId })) throw new ForbiddenError('manage_user')
    if (role === 'restaurant_owner' || role === 'super_admin') throw new RuleError('fixed_role')
    const scopeList: readonly string[] = restaurantId === null ? PLATFORM_PERMISSIONS : RESTAURANT_PERMISSIONS
    const desired = [...new Set(permissions)]
    if (desired.some((x) => !scopeList.includes(x))) throw new RuleError('invalid_input')
    const mine = d.overrides.filter((o) => o.user_id === userId)
    const current = effectivePermissions(role, mine.filter((o) => o.restaurant_id === restaurantId))
    const added = desired.filter((x) => !current.includes(x))
    const removed = current.filter((x) => !desired.includes(x))
    // Only NEWLY added permissions need to be held by the actor; removing is never an escalation.
    if (!canGrant(a, added, restaurantId, role)) throw new ForbiddenError('grant')
    state().setDb((s) => ({
      ...s, overrides: replaceOverrides(s.overrides, userId, restaurantId, role, desired),
      activity: [makeLog(actorRef(a), 'admin.permissions_updated', 'profile', userId, restaurantId, { name: p.full_name, role, added, removed }), ...s.activity],
    }))
  },

  async removeRestaurantMembership(memberId) {
    await wait()
    const a = getActor()
    const d = db()
    const m = d.members.find((x) => x.id === memberId)
    if (!m) throw new RuleError('not_found')
    if (!canManageUser(a, { id: m.user_id, role: m.role, restaurantId: m.restaurant_id })) throw new ForbiddenError('manage_user')
    if (m.role === 'restaurant_owner' && !d.members.some((x) => x.id !== m.id && x.restaurant_id === m.restaurant_id && x.role === 'restaurant_owner' && x.status === 'active')) throw new RuleError('last_owner')
    const name = d.profiles.find((p) => p.id === m.user_id)?.full_name ?? ''
    state().setDb((s) => ({
      ...s,
      members: s.members.filter((x) => x.id !== memberId),
      overrides: s.overrides.filter((o) => !(o.user_id === m.user_id && o.restaurant_id === m.restaurant_id)),
      activity: [makeLog(actorRef(a), 'admin.membership_removed', 'profile', m.user_id, m.restaurant_id, { name, role: m.role }), ...s.activity],
    }))
  },

  async listAdminActivity(userId, page) {
    await wait()
    requirePlatform('admins.view')
    const items = db().activity.filter((x) => x.actor_id === userId || x.entity_id === userId)
    return paginate(items, page, 8)
  },

  async getMyPermissions(): Promise<MyPermissions> {
    await wait(80)
    const a = getActor()
    return {
      profile: db().profiles.find((p) => p.id === a.profile.id)!, userId: a.profile.id, status: a.profile.status, platformRole: a.profile.platform_role, platformPerms: a.platformPerms,
      memberships: a.memberships.filter((m) => m.status === 'active').map((m) => ({ restaurantId: m.restaurant_id, restaurantName: db().restaurants.find((r) => r.id === m.restaurant_id)?.name ?? '', role: m.role, perms: a.restaurantPerms[m.restaurant_id] ?? [] })),
    }
  },
  async listInvitableRestaurants({ search }) {
    await wait(120)
    const a = getActor()
    const s = q(search)
    return db().restaurants
      .filter((r) => r.status === 'active' && canInviteRole(a, 'waiter', r.id) && (!s || r.name.toLowerCase().includes(s)))
      .map((r) => ({ id: r.id, name: r.name }))
      .sort((x, y) => x.name.localeCompare(y.name))
      .slice(0, 50)
  },
}
