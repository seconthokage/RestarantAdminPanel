import { useCallback, useEffect, useSyncExternalStore } from 'react'

export type AdminTheme = 'dark' | 'light'
const KEY = 'nexora-admin-theme'
const listeners = new Set<() => void>()
const read = (): AdminTheme => { try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' } }
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }

/** Admin theme (default dark), stored in localStorage. While a component using it is mounted, `html.light` is set when the theme is light.
 *  Customer pages never mount it, so they stay light with the restaurant's own colours. */
export function useAdminTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => 'dark' as AdminTheme)
  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light')
    return () => document.documentElement.classList.remove('light')
  }, [theme])
  const setTheme = useCallback((next: AdminTheme) => {
    try { localStorage.setItem(KEY, next) } catch { /* private mode: keep it for this session only */ }
    listeners.forEach((l) => l())
  }, [])
  return { theme, setTheme, toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark') }
}
