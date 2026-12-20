import { Logo } from '@/components/shared/Logo'
import { ThemeToggle } from '@/components/shared/ThemeToggle'
import { useAdminTheme } from '@/components/shared/useAdminTheme'
import { usePermissions } from '@/features/administrators/hooks'
import { usePublicBranding } from '@/features/branding/hooks'
import { AdminShell } from './AdminShell'
import { platformNav } from './nav'

export function SuperAdminLayout() {
  useAdminTheme()
  const { name } = usePublicBranding()
  const { can } = usePermissions()
  return (
    <AdminShell groups={platformNav} sidebarHeader={<Logo />} sidebarFooter={<ThemeToggle />} rootTitle={name} settingsPath="/platform/settings" showNotifications={can('notifications.view')} />
  )
}
