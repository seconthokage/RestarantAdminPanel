const mode = (import.meta.env.VITE_DATA_MODE as string | undefined) ?? 'demo'
if (mode !== 'demo' && mode !== 'supabase') throw new Error(`Unknown VITE_DATA_MODE: ${mode}`)
/** demo = everything in this browser; supabase = the real backend. */
export const isDemoMode = mode === 'demo'
