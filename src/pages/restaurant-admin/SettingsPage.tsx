import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/shared/EmptyState'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useT } from '@/hooks/useT'
import type { TKey } from '@/lib/i18n'
import { useMyRestaurant, useRestaurantPerms } from '@/features/restaurant/hooks'
import { BrandingTab } from '@/features/restaurant/BrandingTab'
import { DeliveryTab, HoursTab, NotifyTab } from '@/features/restaurant/OperationsTabs'
import { ProfileTab } from '@/features/restaurant/ProfileTab'

const TABS = ['profile', 'branding', 'hours', 'delivery', 'notifications'] as const
type Tab = (typeof TABS)[number]

export default function SettingsPage() {
  const { t } = useT()
  const [sp, setSp] = useSearchParams()
  const { can, isLoading: permsLoading } = useRestaurantPerms()
  const { data: r, isLoading, error, refetch } = useMyRestaurant()
  const settings = can('settings.manage')
  const branding = can('branding.manage')
  const allowed = TABS.filter((x) => (x === 'branding' ? branding : settings))
  const param = sp.get('tab')
  const tab: Tab = allowed.find((x) => x === param) ?? allowed[0]
  const [dirty, setDirty] = useState<Partial<Record<Tab, boolean>>>({})
  const mark = useCallback((x: Tab, v: boolean) => setDirty((d) => (!!d[x] === v ? d : { ...d, [x]: v })), [])
  const onDirty = {
    profile: useCallback((v: boolean) => mark('profile', v), [mark]),
    branding: useCallback((v: boolean) => mark('branding', v), [mark]),
    hours: useCallback((v: boolean) => mark('hours', v), [mark]),
    delivery: useCallback((v: boolean) => mark('delivery', v), [mark]),
    notifications: useCallback((v: boolean) => mark('notifications', v), [mark]),
  }

  const title = <PageHeader title={t('rnav.settings')} />
  if (error) return <>{title}<QueryError error={error} onRetry={() => refetch()} /></>
  if (isLoading || permsLoading || !r) return <>{title}<Skeleton className="h-96 w-full rounded-xl" /></>
  if (!allowed.length) return <>{title}<EmptyState title={t('r.settings.noTab')} /></>

  return (
    <>
      {title}
      <Tabs value={tab} onValueChange={(v) => setSp((p) => { const n = new URLSearchParams(p); n.set('tab', String(v)); return n }, { replace: true })}>
        <div className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          <TabsList className="h-auto min-h-9 gap-0.5">
            {allowed.map((x) => (
              <TabsTrigger key={x} value={x}>
                {t(`r.settings.tabs.${x}` as TKey)}
                {dirty[x] && <><span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" /><span className="sr-only">({t('dr.settings.tabUnsaved')})</span></>}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {/* Panels stay mounted so unsaved edits survive a tab switch; each is re-created only when its own saved data changes. */}
        <div className="pt-3">
          {settings && <TabsContent keepMounted value="profile"><ProfileTab key={JSON.stringify([r.name, r.slug, r.description, r.address, r.phone, r.email, r.social_links])} restaurant={r} canEdit onDirty={onDirty.profile} /></TabsContent>}
          {branding && <TabsContent keepMounted value="branding"><BrandingTab key={JSON.stringify([r.logo_url, r.cover_image_url, r.primary_color, r.secondary_color])} restaurant={r} canEdit canProfile={settings} onDirty={onDirty.branding} /></TabsContent>}
          {settings && <TabsContent keepMounted value="hours"><HoursTab key={JSON.stringify(r.opening_hours)} restaurant={r} canEdit onDirty={onDirty.hours} /></TabsContent>}
          {settings && <TabsContent keepMounted value="delivery"><DeliveryTab key={JSON.stringify(r.delivery)} restaurant={r} canEdit onDirty={onDirty.delivery} /></TabsContent>}
          {settings && <TabsContent keepMounted value="notifications"><NotifyTab key={JSON.stringify(r.notifications)} restaurant={r} canEdit onDirty={onDirty.notifications} /></TabsContent>}
        </div>
      </Tabs>
    </>
  )
}
