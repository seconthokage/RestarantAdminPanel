import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { RuleError } from '../errors'
import type { Backend } from './adapter'

const BUCKET = 'media'
let client: SupabaseClient | null = null

/** Lazily created, so demo mode never touches the network. Only the public (anon / publishable) key belongs here. */
export function getSupabase(): SupabaseClient {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required when VITE_DATA_MODE=supabase')
  client = createClient(url, key)
  return client
}

function toBlob(dataUrl: string) {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  return new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: 'image/webp' })
}

export function createBackend(): Backend {
  const sb = getSupabase()
  const files = sb.storage.from(BUCKET)
  return {
    rpc: async (fn, p) => sb.rpc(fn, { p }),
    upload: async (path, dataUrl) => ({ error: (await files.upload(path, toBlob(dataUrl), { upsert: true, contentType: 'image/webp' })).error }),
    remove: async (path) => ({ error: (await files.remove([path])).error }),
    mediaBase: files.getPublicUrl('').data.publicUrl.replace(/\/*$/, '/'),
    origin: location.origin,
    async authenticateInvitee({ email, password, fullName, token }) {
      const { data: { user } } = await sb.auth.getUser()
      if (user?.email?.toLowerCase() === email) return 'ready'
      const login = await sb.auth.signInWithPassword({ email, password })
      if (login.data.session) return 'ready'
      if (login.error?.code === 'email_not_confirmed') return 'confirm'
      const { data, error } = await sb.auth.signUp({
        email, password, options: { data: { full_name: fullName }, emailRedirectTo: `${location.origin}/invite?token=${encodeURIComponent(token)}` },
      })
      // An existing account with another password: Supabase reports it as an error, or (with confirmation on) as a user without identities.
      if (error?.code === 'user_already_exists' || (data.user && data.user.identities?.length === 0)) throw new RuleError('wrong_password')
      if (error) throw new RuleError(error.code === 'weak_password' ? 'invalid_input' : error.code === 'over_email_send_rate_limit' ? 'rate_limited' : 'auth_failed')
      return data.session ? 'ready' : 'confirm'
    },
  }
}
