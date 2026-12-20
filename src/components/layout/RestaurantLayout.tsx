import { useLayoutEffect } from 'react'
import { ThemeToggle } from '@/components/shared/ThemeToggle'
import { useAdminTheme } from '@/components/shared/useAdminTheme'
import { useT } from '@/hooks/useT'
import { usePublicBranding } from '@/features/branding/hooks'
import { useRealtimeOrders } from '@/features/orders/hooks'
import { useMyRestaurant, useRestaurantId } from '@/features/restaurant/hooks'
import { RestaurantAvatar } from '@/features/restaurants/RestaurantAvatar'
import { AdminShell } from './AdminShell'
import { restaurantNav } from './nav'

/** Restaurant admin tokens live on <body> so portals (sheets, dialogs, menus) share them. */
function useRestaurantScope() {
  useLayoutEffect(() => {
    document.body.classList.add('theme-restaurant')
    return () => document.body.classList.remove('theme-restaurant')
  }, [])
}

/** Restaurant panel shell: shows the RESTAURANT's own name and logo. The platform name only appears small in the footer. */
export function RestaurantLayout() {
  const { t } = useT()
  useRestaurantScope()
  useAdminTheme()
  const platform = usePublicBranding()
  const { data } = useMyRestaurant()
  useRealtimeOrders(useRestaurantId())
  const name = data?.name ?? t('common.restaurant')
  const avatar = data ?? { name, logo_url: null, primary_color: '#3A3F4A' }
  return (
    <AdminShell
      groups={restaurantNav}
      rootTitle={name}
      settingsPath="/dashboard/settings"
      topbarLead={<RestaurantAvatar restaurant={avatar} className="size-7 rounded-md text-xs" />}
      sidebarHeader={
        <div className="flex min-w-0 items-center gap-2.5">
          <RestaurantAvatar restaurant={avatar} className="size-8 rounded-lg" />
          <span className="truncate text-sm font-semibold">{name}</span>
        </div>
      }
      sidebarFooter={<div className="flex flex-col gap-3"><ThemeToggle className="self-start" /><span>{t('r.poweredBy', { name: platform.name })}</span></div>}
    />
  )
}
