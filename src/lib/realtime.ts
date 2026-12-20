// Demo "realtime": other browser tabs learn about changes through BroadcastChannel (+ the `storage` event as a fallback), then
// rehydrate the persisted demo store and invalidate matching queries. In supabase mode the same subscribe functions open Supabase Realtime
// channels: staff get row changes filtered by restaurant_id (RLS-protected), guests a content-free ping on their own order's topic.
import { useDemoStore } from '@/services/demo/store'
import { isDemoMode } from '@/services/mode'
import { getSupabase } from '@/services/supabase/client'

export interface RealtimeEvent { type: 'orders' | 'tables'; restaurantId: string; /** a brand-new order arrived (sound) */ created?: boolean }

const CHANNEL = 'nexora-demo'
const STORE_KEY = 'nexora-demo-db'
type Listener = (e: RealtimeEvent, remote: boolean) => void
const listeners = new Set<Listener>()
let channel: BroadcastChannel | null = null
let started = false

function ensure() {
  if (started || typeof BroadcastChannel === 'undefined') return
  started = true
  channel = new BroadcastChannel(CHANNEL)
  ;(channel as unknown as { unref?: () => void }).unref?.()
  channel.onmessage = (m: MessageEvent<RealtimeEvent>) => {
    const e = m.data
    if (e && (e.type === 'orders' || e.type === 'tables') && typeof e.restaurantId === 'string') listeners.forEach((l) => l(e, true))
  }
}

/** Called by the demo service after a mutation. Notifies this tab's subscribers and every other tab. */
export function broadcast(type: RealtimeEvent['type'], restaurantId: string, created = false) {
  ensure()
  const e: RealtimeEvent = { type, restaurantId, created }
  listeners.forEach((l) => l(e, false))
  channel?.postMessage(e)
}

/** Subscribes to events of ONE restaurant (events of other tenants are filtered out). Returns the unsubscribe function. */
export function subscribeRealtime(restaurantId: string, fn: (e: RealtimeEvent, remote: boolean) => void): () => void {
  if (!isDemoMode) return remoteStaffChannel(restaurantId, (e) => fn(e, true))
  ensure()
  const l: Listener = (e, remote) => {
    if (e.restaurantId !== restaurantId) return
    if (remote) void useDemoStore.persist.rehydrate()
    fn(e, remote)
  }
  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== STORE_KEY) return
    void useDemoStore.persist.rehydrate()
    fn({ type: 'orders', restaurantId }, true)
    fn({ type: 'tables', restaurantId }, true)
  }
  listeners.add(l)
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(l); window.removeEventListener('storage', onStorage) }
}

let seq = 0 // two components may watch the same restaurant: each needs its own channel name
function remoteStaffChannel(restaurantId: string, fn: (e: RealtimeEvent) => void) {
  const sb = getSupabase()
  const filter = `restaurant_id=eq.${restaurantId}`
  const ch = sb.channel(`staff:${restaurantId}:${++seq}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter }, (m) => fn({ type: 'orders', restaurantId, created: m.eventType === 'INSERT' }))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tables', filter }, () => fn({ type: 'tables', restaurantId }))
    .subscribe()
  return () => { void sb.removeChannel(ch) }
}

/** A guest watching one order. `restaurantId` is only needed by the demo channel. */
export function subscribeOrder(orderId: string, restaurantId: string | undefined, fn: () => void): () => void {
  if (isDemoMode) return restaurantId ? subscribeRealtime(restaurantId, (e) => { if (e.type === 'orders') fn() }) : () => {}
  const sb = getSupabase()
  const ch = sb.channel(`order:${orderId}`).on('broadcast', { event: 'changed' }, fn).subscribe()
  return () => { void sb.removeChannel(ch) }
}

// ---- new-order sound (respects browser autoplay: only after the first user interaction) ----
let interacted = false
let ctx: AudioContext | null = null
if (typeof window !== 'undefined') {
  const mark = () => { interacted = true; window.removeEventListener('pointerdown', mark); window.removeEventListener('keydown', mark) }
  window.addEventListener('pointerdown', mark)
  window.addEventListener('keydown', mark)
}

export function playOrderBeep() {
  if (!interacted || typeof AudioContext === 'undefined') return
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
    const now = ctx.currentTime
    ;[880, 1175].forEach((f, i) => {
      const o = ctx!.createOscillator()
      const g = ctx!.createGain()
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, now + i * 0.16)
      g.gain.exponentialRampToValueAtTime(0.2, now + i * 0.16 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.14)
      o.connect(g).connect(ctx!.destination)
      o.start(now + i * 0.16)
      o.stop(now + i * 0.16 + 0.15)
    })
  } catch { /* audio not available */ }
}
