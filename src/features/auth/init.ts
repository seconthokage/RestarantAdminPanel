// Supabase mode only: keeps the session store in step with Supabase Auth. Nothing here runs in demo mode.
import type { AuthChangeEvent } from '@supabase/supabase-js'
import { queryClient } from '@/lib/query'
import { api, isDemoMode } from '@/services'
import { ForbiddenError } from '@/services/errors'
import { getSupabase } from '@/services/supabase/client'
import { useSession } from '@/stores/session'

let started = false
let seq = 0

/** Re-reads profile and memberships, e.g. after accepting an invitation in this session. */
export async function reloadSession() {
  if (isDemoMode) return
  queryClient.removeQueries({ queryKey: ['me'] }) // the cached answer has no role yet and would bounce the person to /403
  await load()
}

async function load() {
  const mine = ++seq
  try {
    const data = await api.getMyPermissions()
    if (mine === seq) useSession.getState().applyLoaded(data)
  } catch (e) {
    if (mine !== seq) return
    if (e instanceof ForbiddenError && e.message === 'mfa_required') useSession.getState().clear('mfa_required')
    else if (e instanceof ForbiddenError) {
      useSession.getState().clear('suspended')
      void getSupabase().auth.signOut()
    } else useSession.getState().clear() // e.g. offline: show the login page, the session itself is untouched
  }
}

function onEvent(event: AuthChangeEvent, hasSession: boolean) {
  if (event === 'TOKEN_REFRESHED') return
  if (event === 'SIGNED_OUT' || !hasSession) {
    seq++
    useSession.getState().clear()
    if (event === 'SIGNED_OUT') queryClient.clear()
    return
  }
  void load()
}

export function initAuth() {
  if (isDemoMode || started) return
  started = true
  getSupabase().auth.onAuthStateChange((event, session) => {
    // supabase-js holds a lock while this runs: awaiting another supabase call here would deadlock, so defer.
    setTimeout(() => onEvent(event, !!session), 0)
  })
}
