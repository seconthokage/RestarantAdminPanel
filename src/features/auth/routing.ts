// Pure routing rules for sign-in. UX only: the database re-checks every call.
import type { PlatformRole, RestaurantRole } from '@/types/db'

/** Only same-origin absolute paths: rejects "//host", "/\host", full URLs and anything with control characters. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return null
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\\]/.test(next)) return null
  return next
}

/** The area a person lands in. null = signed in but without any role. */
export function homeFor(platformRole: PlatformRole, restaurantRole: RestaurantRole | undefined): '/platform' | '/kitchen' | '/dashboard' | null {
  if (platformRole === 'super_admin' || platformRole === 'platform_admin') return '/platform'
  if (restaurantRole === 'kitchen_staff') return '/kitchen'
  return restaurantRole ? '/dashboard' : null
}

/** `next` is honoured only inside the person's own area (same rule as the demo login). */
export function whereAfterLogin(platformRole: PlatformRole, restaurantRole: RestaurantRole | undefined, next?: string | null): string | null {
  const home = homeFor(platformRole, restaurantRole)
  if (!home) return null
  const n = safeNext(next)
  return n && (n === home || n.startsWith(`${home}/`) || n.startsWith(`${home}?`)) ? n : home
}

/** Keeps the previously selected restaurant while it is still a membership, otherwise the first one. */
export function pickMembership<T extends { restaurantId: string }>(memberships: readonly T[], savedId: string | undefined): T | undefined {
  return memberships.find((m) => m.restaurantId === savedId) ?? memberships[0]
}

export type LoginErrorKind = 'wrong' | 'unconfirmed' | 'rate' | 'failed'

/** Maps a Supabase sign-in error to what the person may be told. Unknown account, wrong password and banned user all look the same on purpose. */
export function loginErrorKind(e: { code?: string; status?: number; name?: string }): LoginErrorKind {
  if (e.code === 'email_not_confirmed') return 'unconfirmed'
  if (e.status === 429 || /rate_limit/.test(e.code ?? '')) return 'rate'
  if (e.code === 'invalid_credentials' || e.code === 'user_banned' || e.code === 'user_not_found' || e.status === 400) return 'wrong'
  return 'failed'
}
