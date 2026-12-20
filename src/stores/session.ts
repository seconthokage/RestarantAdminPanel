import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { pickMembership } from '@/features/auth/routing'
import { isDemoMode } from '@/services/mode'
import { DEMO } from '@/services/demo/seed'
import { getSupabase } from '@/services/supabase/client'
import type { MyPermissions } from '@/services/types'
import type { Profile, RestaurantRole } from '@/types/db'

// Demo mode: the session is stored in localStorage and trivially forgeable; the demo service layer re-checks every call.
// Supabase mode: the Supabase Auth session is the truth. `user` is never read from localStorage (only the selected restaurantId is kept);
// it is loaded from the database (getMyPermissions) by features/auth/init.ts, and RLS enforces access server-side.
export type DemoKind = 'super_admin' | 'platform_admin_limited' | 'restaurant_owner' | 'waiter' | 'kitchen_staff'
/** suspended = the account may not sign in; mfa_required = a second factor (TOTP) is still missing for this session. */
export type AuthIssue = 'suspended' | 'mfa_required' | null

interface SessionState {
  user: Profile | null
  restaurantRole?: RestaurantRole
  restaurantId?: string
  /** False until the first auth check finished (always true in demo mode), so guards do not flash a redirect. */
  ready: boolean
  issue: AuthIssue
  signInAsDemo: (kind: DemoKind) => void
  signOut: () => void
  /** Supabase mode: applies a freshly loaded profile + memberships. */
  applyLoaded: (mine: MyPermissions) => void
  /** Supabase mode: no signed-in user (keeps `issue` so the login page can explain why). */
  clear: (issue?: AuthIssue) => void
  selectRestaurant: (id: string, role: RestaurantRole) => void
}

const cleared = { user: null, restaurantRole: undefined, restaurantId: undefined } as const

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      user: null,
      ready: isDemoMode,
      issue: null,
      signInAsDemo: (kind) => {
        if (kind === 'super_admin') set({ user: DEMO.superAdmin, restaurantRole: undefined, restaurantId: undefined })
        else if (kind === 'platform_admin_limited') set({ user: DEMO.limitedAdmin, restaurantRole: undefined, restaurantId: undefined })
        else if (kind === 'restaurant_owner') set({ user: DEMO.bellaOwner, restaurantRole: 'restaurant_owner', restaurantId: DEMO.bellaRestaurantId })
        else if (kind === 'waiter') set({ user: DEMO.bellaWaiter, restaurantRole: 'waiter', restaurantId: DEMO.bellaRestaurantId })
        else set({ user: DEMO.bellaKitchen, restaurantRole: 'kitchen_staff', restaurantId: DEMO.bellaRestaurantId })
      },
      signOut: () => {
        set({ ...cleared, issue: null })
        // Local state is cleared at once; the SIGNED_OUT event clears the query cache.
        if (!isDemoMode) void getSupabase().auth.signOut()
      },
      applyLoaded: (mine) => {
        const m = pickMembership(mine.memberships, get().restaurantId)
        set({ user: mine.profile, restaurantId: m?.restaurantId, restaurantRole: m?.role, issue: null, ready: true })
      },
      clear: (issue) => set({ ...cleared, issue: issue ?? get().issue, ready: true }),
      selectRestaurant: (id, role) => set({ restaurantId: id, restaurantRole: role }),
    }),
    {
      name: 'nexora-session',
      partialize: (s) => (isDemoMode ? { user: s.user, restaurantRole: s.restaurantRole, restaurantId: s.restaurantId } : { restaurantId: s.restaurantId }),
      // Never trust a persisted user outside demo mode (an old demo session in localStorage must not count).
      merge: (saved, current) => ({ ...current, ...(saved as object), ...(isDemoMode ? {} : { user: null, restaurantRole: undefined }) }),
    },
  ),
)
