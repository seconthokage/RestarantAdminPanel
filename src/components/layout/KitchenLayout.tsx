import { LogOut } from 'lucide-react'
import { Suspense, useLayoutEffect } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { Logo } from '@/components/shared/Logo'
import { ThemeToggle } from '@/components/shared/ThemeToggle'
import { useAdminTheme } from '@/components/shared/useAdminTheme'
import { Button } from '@/components/ui/button'
import { useT } from '@/hooks/useT'
import { useSession } from '@/stores/session'
import { PageSkeleton } from './AdminShell'

export function KitchenLayout() {
  const { t } = useT()
  const nav = useNavigate()
  const { user, signOut } = useSession()
  useAdminTheme()
  useLayoutEffect(() => {
    document.body.classList.add('theme-restaurant')
    return () => document.body.classList.remove('theme-restaurant')
  }, [])
  return (
    <div className="theme-admin flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-16 items-center justify-between border-b bg-sidebar px-4 sm:px-6">
        <Logo size="sm" />
        <div className="flex items-center gap-3 text-sm">
          <ThemeToggle className="hidden sm:inline-flex" />
          <span className="hidden text-muted-foreground sm:inline">{user?.full_name}</span>
          <Button variant="ghost" className="h-11" onClick={() => { signOut(); nav('/login') }}><LogOut /> {t('common.signOut')}</Button>
        </div>
      </header>
      <main className="flex-1 p-4 sm:p-6"><Suspense fallback={<PageSkeleton />}><Outlet /></Suspense></main>
    </div>
  )
}
