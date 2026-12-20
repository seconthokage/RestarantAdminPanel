import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { PageSkeleton } from '@/components/layout/AdminShell'
import { hasPlatformPerm, type PlatformPermission, type RestaurantPermission } from '@/features/administrators/permissions'
import { ErrorState } from '@/components/shared/ErrorState'
import { actorFromMine, useMyPermissions } from '@/features/administrators/hooks'
import { useRestaurantPerms } from '@/features/restaurant/hooks'
import { useT } from '@/hooks/useT'
import { isDemoMode } from '@/services'
import { ForbiddenError } from '@/services/errors'
import { useDemoStore } from '@/services/demo/store'
import { useSession } from '@/stores/session'
import type { MyPermissions } from '@/services/types'
import type { PlatformRole, RestaurantRole } from '@/types/db'

// Client-side guards are UX only. In supabase mode RLS / the database functions enforce access; the demo service layer
// re-checks every call against the fresh profile, so a forged session cannot widen its access.
// The implementation is picked once at module level (isDemoMode), so there are no conditional hooks.

/** Fresh profile from the db (not the session's cached copy). Suspended or deleted accounts are signed out. */
function useFreshProfile() {
  const user = useSession((s) => s.user)
  const signOut = useSession((s) => s.signOut)
  const fresh = useDemoStore((s) => (user ? s.db.profiles.find((p) => p.id === user.id) : undefined))
  const blocked = !!user && (!fresh || fresh.status === 'suspended')
  useEffect(() => { if (blocked) signOut() }, [blocked, signOut])
  return { user, fresh, blocked }
}

const loginUrl = (pathname: string, search: string) => `/login?next=${encodeURIComponent(pathname + search)}`

function DemoRequireAuth() {
  const { user, blocked } = useFreshProfile()
  const loc = useLocation()
  if (blocked) return <Navigate to="/login?reason=suspended" replace />
  if (!user) return <Navigate to={loginUrl(loc.pathname, loc.search)} replace />
  return <Outlet />
}

function DemoRequirePlatformRole({ roles }: { roles: PlatformRole[] }) {
  const { user, fresh, blocked } = useFreshProfile()
  const loc = useLocation()
  if (blocked) return <Navigate to="/login?reason=suspended" replace />
  if (!user || !fresh) return <Navigate to={loginUrl(loc.pathname, loc.search)} replace />
  if (!roles.includes(fresh.platform_role)) return <Navigate to="/403" replace />
  return <Outlet />
}

/** Fresh membership from the db (not the role cached in the session): role changes, suspension or removal apply immediately. */
function DemoRequireRestaurantRole({ roles }: { roles: RestaurantRole[] }) {
  const { user, blocked } = useFreshProfile()
  const restaurantId = useSession((s) => s.restaurantId)
  const role = useDemoStore((s) =>
    user && restaurantId ? s.db.members.find((m) => m.user_id === user.id && m.restaurant_id === restaurantId && m.status === 'active')?.role : undefined)
  const loc = useLocation()
  if (blocked) return <Navigate to="/login?reason=suspended" replace />
  if (!user) return <Navigate to={loginUrl(loc.pathname, loc.search)} replace />
  if (!role || !roles.includes(role)) return <Navigate to="/403" replace />
  return <Outlet />
}


// ---- Supabase mode: the Supabase session is the truth; role and membership come fresh from the database (useMyPermissions). ----
type Gate = { state: 'wait' } | { state: 'error'; retry: () => void } | { state: 'login'; to: string } | { state: 'ok'; mine: MyPermissions }

function useSbGate(): Gate {
  const ready = useSession((s) => s.ready)
  const user = useSession((s) => s.user)
  const issue = useSession((s) => s.issue)
  const signOut = useSession((s) => s.signOut)
  const loc = useLocation()
  const mine = useMyPermissions()
  const denied = mine.error instanceof ForbiddenError && mine.error.message !== 'mfa_required'
  const needsMfa = mine.error instanceof ForbiddenError && mine.error.message === 'mfa_required'
  const clear = useSession((s) => s.clear)
  useEffect(() => { if (denied) signOut() }, [denied, signOut])
  useEffect(() => { if (needsMfa) clear('mfa_required') }, [needsMfa, clear])
  if (!ready || (user && needsMfa)) return { state: 'wait' }
  if (issue === 'suspended' || denied) return { state: 'login', to: '/login?reason=suspended' }
  if (!user) return { state: 'login', to: loginUrl(loc.pathname, loc.search) }
  // A failed refetch keeps the last good answer. Never send a signed-in person to /login for a network error: it would send them straight back.
  if (mine.data) return { state: 'ok', mine: mine.data }
  return mine.error ? { state: 'error', retry: () => void mine.refetch() } : { state: 'wait' }
}

function GateError({ retry }: { retry: () => void }) {
  const { t } = useT()
  return <ErrorState message={t('common.error')} onRetry={retry} />
}

function SbRequireAuth() {
  const g = useSbGate()
  if (g.state === 'wait') return <PageSkeleton />
  if (g.state === 'error') return <GateError retry={g.retry} />
  if (g.state === 'login') return <Navigate to={g.to} replace />
  return <Outlet />
}

function SbRequirePlatformRole({ roles }: { roles: PlatformRole[] }) {
  const g = useSbGate()
  if (g.state === 'wait') return <PageSkeleton />
  if (g.state === 'error') return <GateError retry={g.retry} />
  if (g.state === 'login') return <Navigate to={g.to} replace />
  return roles.includes(g.mine.platformRole) ? <Outlet /> : <Navigate to="/403" replace />
}

function SbRequireRestaurantRole({ roles }: { roles: RestaurantRole[] }) {
  const g = useSbGate()
  const restaurantId = useSession((s) => s.restaurantId)
  if (g.state === 'wait') return <PageSkeleton />
  if (g.state === 'error') return <GateError retry={g.retry} />
  if (g.state === 'login') return <Navigate to={g.to} replace />
  const role = g.mine.memberships.find((m) => m.restaurantId === restaurantId)?.role
  return role && roles.includes(role) ? <Outlet /> : <Navigate to="/403" replace />
}

export const RequireAuth = isDemoMode ? DemoRequireAuth : SbRequireAuth
export const RequirePlatformRole = isDemoMode ? DemoRequirePlatformRole : SbRequirePlatformRole
export const RequireRestaurantRole = isDemoMode ? DemoRequireRestaurantRole : SbRequireRestaurantRole

/** Restaurant route guard by permission (UX only; the service re-checks). */
export function RequireRestaurantPerm({ perms }: { perms: RestaurantPermission[] }) {
  const { canAny, isLoading } = useRestaurantPerms()
  if (isLoading) return <PageSkeleton />
  if (!canAny(perms)) return <Navigate to="/403" replace />
  return <Outlet />
}

/** Platform route guard by permission (UX only; the service re-checks). */
export function RequirePermission({ perm }: { perm: PlatformPermission }) {
  const q = useMyPermissions()
  if (q.isLoading) return <PageSkeleton />
  if (!q.data || !hasPlatformPerm(actorFromMine(q.data), perm)) return <Navigate to="/403" replace />
  return <Outlet />
}
