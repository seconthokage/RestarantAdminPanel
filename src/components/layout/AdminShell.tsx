import { Bell, ChevronRight, FlaskConical, LogOut, Menu, Settings, ShieldCheck } from 'lucide-react'
import { Suspense, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useMatches, useNavigate } from 'react-router-dom'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useT } from '@/hooks/useT'
import type { TKey } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useMyPermissions, usePermissions } from '@/features/administrators/hooks'
import { useNewOrdersBadge } from '@/features/orders/hooks'
import { useRestaurantPerms } from '@/features/restaurant/hooks'
import { usePendingApplicationsCount } from '@/features/applications/hooks'
import { useUnreadCount } from '@/features/notifications/hooks'
import { isDemoMode } from '@/services'
import { useLocaleStore } from '@/stores/locale'
import { useSession } from '@/stores/session'
import type { Locale } from '@/lib/i18n'
import type { NavGroup } from './nav'

export interface RouteHandle { titleKey?: TKey }

function NavList({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const { t } = useT()
  const { can, isLoading } = usePermissions()
  const rp = useRestaurantPerms()
  const hasPerms = groups.some((g) => g.items.some((i) => i.perm))
  // UX only: hide what the user cannot open. The service layer enforces regardless.
  const visible = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => (!i.perm || (!isLoading && can(i.perm))) && (!i.rperm || (!rp.isLoading && rp.canAny(i.rperm)))) }))
    .filter((g) => g.items.length > 0)
  const pending = usePendingApplicationsCount(hasPerms && can('applications.review'))
  const newOrders = useNewOrdersBadge(!hasPerms && !rp.isLoading && rp.can('orders.view'))
  return (
    <nav className="flex flex-col gap-5 px-3 py-4" aria-label="Main">
      {visible.map((g, gi) => (
        <div key={gi} className="flex flex-col gap-0.5">
          {g.label && <div className="px-2 pb-1 text-xs font-medium text-muted-foreground">{t(g.label)}</div>}
          {g.items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground',
                  isActive && 'bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                )
              }
            >
              <item.icon className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{t(item.label)}</span>
              {item.badge === 'orders' && newOrders > 0 && (
                <span className="tnum rounded-md bg-accent px-1.5 text-xs font-semibold text-accent-foreground" aria-label={t('o.orders.newBadge', { n: newOrders })}>{newOrders}</span>
              )}
              {item.badge === 'applications' && !!pending.data && (
                <span className="tnum rounded-md bg-accent px-1.5 text-xs font-semibold text-accent-foreground">{pending.data}</span>
              )}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  )
}

function Breadcrumb({ rootTitle }: { rootTitle: string }) {
  const { t } = useT()
  const matches = useMatches()
  const titles = matches.map((m) => (m.handle as RouteHandle | undefined)?.titleKey).filter((k): k is TKey => !!k)
  return (
    <ol className="flex min-w-0 items-center gap-1 text-sm">
      <li className="truncate text-muted-foreground">{rootTitle}</li>
      {titles.map((k, i) => (
        <li key={k} className="flex min-w-0 items-center gap-1">
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className={cn('truncate', i === titles.length - 1 ? 'font-semibold' : 'text-muted-foreground')}>{t(k)}</span>
        </li>
      ))}
    </ol>
  )
}

export function AdminShell({ groups, sidebarHeader, sidebarFooter, topbarLead, rootTitle, settingsPath, showNotifications }: {
  groups: NavGroup[]
  sidebarHeader: ReactNode
  sidebarFooter?: ReactNode
  /** Small element before the breadcrumb (e.g. the restaurant logo). */
  topbarLead?: ReactNode
  rootTitle: string
  settingsPath: string
  showNotifications?: boolean
}) {
  const { t } = useT()
  const nav = useNavigate()
  const { user, restaurantRole, restaurantId, signOut, selectRestaurant } = useSession()
  // Several restaurants (supabase mode only: the demo accounts have one): a switcher in the user menu of the restaurant panel.
  const memberships = useMyPermissions().data?.memberships ?? []
  const canSwitch = !isDemoMode && !settingsPath.startsWith('/platform') && memberships.length > 1
  const { locale, setLocale } = useLocaleStore()
  const { can } = usePermissions()
  const rp = useRestaurantPerms()
  // Platform settings need settings.manage; restaurant settings need settings.manage or branding.manage.
  const showSettings = settingsPath.startsWith('/platform') ? can('settings.manage') : rp.canAny(['settings.manage', 'branding.manage'])
  const [open, setOpen] = useState(false)
  const unread = useUnreadCount(!!showNotifications).data ?? 0
  const roleLabel = restaurantRole ? t(`roles.${restaurantRole}`) : user ? t(`roles.${user.platform_role}`) : ''

  return (
    <div className="theme-admin min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col overflow-y-auto border-r bg-sidebar lg:flex">
        <div className="flex h-14 shrink-0 items-center border-b px-4">{sidebarHeader}</div>
        <NavList groups={groups} />
        {sidebarFooter && <div className="mt-auto border-t px-4 py-3 text-xs text-muted-foreground">{sidebarFooter}</div>}
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[248px] gap-0 bg-sidebar p-0">
          <SheetTitle className="sr-only">{t('common.openMenu')}</SheetTitle>
          <div className="flex h-14 shrink-0 items-center border-b px-4">{sidebarHeader}</div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto"><NavList groups={groups} onNavigate={() => setOpen(false)} />{sidebarFooter && <div className="mt-auto border-t px-4 py-3 text-xs text-muted-foreground">{sidebarFooter}</div>}</div>
        </SheetContent>
      </Sheet>

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background px-4 lg:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t('common.openMenu')} onClick={() => setOpen(true)}>
            <Menu />
          </Button>
          {topbarLead}
          <div className="min-w-0 flex-1"><Breadcrumb rootTitle={rootTitle} /></div>
          {isDemoMode && (
            <Tooltip>
              <TooltipTrigger className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium text-info sm:inline-flex">
                <FlaskConical className="size-3.5" aria-hidden />
                {t('common.demoMode')}
              </TooltipTrigger>
              <TooltipContent>{t('common.demoTooltip')}</TooltipContent>
            </Tooltip>
          )}
          {showNotifications && (
            <Link to="/platform/notifications" aria-label={t('common.notifications')} className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'relative')}>
              <Bell />
              {unread > 0 && <span className="tnum absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-bold leading-4 text-accent-foreground">{unread}</span>}
            </Link>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger className="flex h-9 items-center gap-2 rounded-lg px-2 text-sm hover:bg-muted pointer-coarse:h-11 pointer-coarse:min-w-11" aria-label={user?.full_name}>
              <span className="flex size-7 items-center justify-center rounded-full bg-muted text-xs font-semibold">{user?.full_name.slice(0, 1)}</span>
              <span className="hidden max-w-32 truncate sm:block">{user?.full_name}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="flex flex-col">
                  <span className="text-sm font-semibold text-foreground">{user?.full_name}</span>
                  <span className="text-xs text-muted-foreground">{roleLabel}</span>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              {/* Language is a personal preference: available to every role, unlike system settings. Native names on purpose. */}
              <DropdownMenuGroup>
                <DropdownMenuLabel>{t('settings.language')}</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={locale} onValueChange={(v) => setLocale(v as Locale)}>
                  <DropdownMenuRadioItem value="uz">Oʻzbekcha</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="ru">Русский</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              {canSwitch && (
                <>
                  <DropdownMenuGroup>
                    <DropdownMenuLabel>{t('common.switchRestaurant')}</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={restaurantId ?? ''} onValueChange={(id) => {
                      const m = memberships.find((x) => x.restaurantId === id)
                      if (!m) return
                      selectRestaurant(m.restaurantId, m.role)
                      nav(m.role === 'kitchen_staff' ? '/kitchen' : '/dashboard')
                    }}>
                      {memberships.map((m) => <DropdownMenuRadioItem key={m.restaurantId} value={m.restaurantId}>{m.restaurantName}</DropdownMenuRadioItem>)}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                </>
              )}
              {showSettings && <DropdownMenuItem onClick={() => nav(settingsPath)}><Settings /> {t('common.settings')}</DropdownMenuItem>}
              {!isDemoMode && <DropdownMenuItem onClick={() => nav('/account')}><ShieldCheck /> {t('common.accountSecurity')}</DropdownMenuItem>}
              <DropdownMenuItem onClick={() => { signOut(); nav('/login') }}><LogOut /> {t('common.signOut')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 lg:p-6">
          <Suspense fallback={<PageSkeleton />}><Outlet /></Suspense>
        </main>
      </div>
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}
