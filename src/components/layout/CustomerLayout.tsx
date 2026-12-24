import { ShoppingBag, User, UtensilsCrossed } from 'lucide-react'
import { Suspense, useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '@/components/shared/Logo'
import { CartBar } from '@/features/customer/CartBar'
import { CartConflictDialog } from '@/features/customer/CartConflictDialog'
import { usePublicBranding } from '@/features/branding/hooks'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { cartCount, useCartStore } from '@/stores/cart'
import { PageSkeleton } from './AdminShell'

const navLink = ({ isActive }: { isActive: boolean }) =>
  cn('relative flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-medium transition-colors hover:bg-tint sm:px-4', isActive && 'bg-card text-primary')

export function CustomerLayout() {
  const { t } = useT()
  const brand = usePublicBranding()
  const { pathname } = useLocation()
  const count = useCartStore((s) => cartCount(s.lines))
  const showBar = count > 0 && !/^\/(cart|checkout|order)/.test(pathname)

  // Dialogs and toasts render in <body>: give them the customer palette too.
  useEffect(() => {
    document.body.classList.add('theme-customer')
    return () => document.body.classList.remove('theme-customer')
  }, [])

  return (
    <div className="theme-customer flex min-h-screen flex-col bg-background text-foreground">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">{t('c.nav.skip')}</a>
      <header className="bg-sunken">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-2 px-4">
          <Link to="/" aria-label={brand.name} className="flex min-h-11 items-center"><Logo size={pathname.startsWith('/r/') ? 'sm' : 'md'} /></Link>
          <nav aria-label={t('c.nav.main')} className="flex items-center gap-1">
            <NavLink to="/restaurants" className={navLink} aria-label={t('c.nav.restaurants')}><UtensilsCrossed className="size-5" aria-hidden /><span className="hidden sm:inline">{t('c.nav.restaurants')}</span></NavLink>
            <NavLink to="/cart" className={navLink} aria-label={count ? t('c.nav.cartAria', { n: count }) : t('c.nav.cart')}>
              <ShoppingBag className="size-5" aria-hidden /><span className="hidden sm:inline">{t('c.nav.cart')}</span>
              {count > 0 && <span className="tnum min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-semibold leading-5 text-primary-foreground">{count}</span>}
            </NavLink>
            <NavLink to="/profile" className={navLink} aria-label={t('c.nav.profile')}><User className="size-5" aria-hidden /><span className="hidden sm:inline">{t('c.nav.profile')}</span></NavLink>
          </nav>
        </div>
        <div aria-hidden className="ikat-band opacity-60" />
      </header>
      <main id="main" className={cn('mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:py-6', showBar && 'pb-28')}><Suspense fallback={<PageSkeleton />}><Outlet /></Suspense></main>
      <footer className="mt-16 bg-sunken">
        <div aria-hidden className="ikat-band" />
        <div className={cn('mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-8 text-sm text-muted-foreground', showBar && 'pb-24')}>
          <span className="font-display text-xl text-foreground">{brand.slogan}</span>
          <span className="flex flex-wrap items-center gap-x-4">
            <Link to="/login" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t('c.nav.staff')}</Link>
            <a href="/photo-credits.html" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t('c.nav.photos')}</a>
            <span className="tnum">{t('common.footer', { year: new Date().getFullYear(), name: brand.name })}</span>
          </span>
        </div>
      </footer>
      {showBar && <CartBar />}
      <CartConflictDialog />
    </div>
  )
}
