import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { AdministratorsTab } from '@/features/administrators/AdministratorsTab'
import { usePermissions } from '@/features/administrators/hooks'
import { InvitationsTab } from '@/features/administrators/InvitationsTab'
import { InviteSheet, invitableRoles } from '@/features/administrators/InviteSheet'
import { RolesMatrix } from '@/features/administrators/RolesMatrix'
import { useT } from '@/hooks/useT'

const TABS = ['admins', 'invitations', 'roles'] as const
type Tab = (typeof TABS)[number]

export default function AdminsPage() {
  const { t } = useT()
  const { actor } = usePermissions()
  const [sp, setSp] = useSearchParams()
  const [inviting, setInviting] = useState(false)
  const raw = sp.get('tab')
  const tab: Tab = (TABS as readonly string[]).includes(raw ?? '') ? (raw as Tab) : 'admins'
  const canInvite = !!actor && invitableRoles(actor).length > 0

  return (
    <>
      <PageHeader
        title={t('nav.admins')} description={t('sa.admins.description')}
        actions={!actor ? null : canInvite ? (
          <Button onClick={() => setInviting(true)}><UserPlus /> {t('sa.adm.invite')}</Button>
        ) : (
          <Tooltip>
            <TooltipTrigger render={<span tabIndex={0} />}>
              <Button disabled aria-disabled><UserPlus /> {t('sa.adm.invite')}</Button>
            </TooltipTrigger>
            <TooltipContent>{t('sa.adm.noPerm')}</TooltipContent>
          </Tooltip>
        )}
      />
      <Tabs value={tab} onValueChange={(v) => setSp(v === 'admins' ? {} : { tab: String(v) }, { replace: true })}>
        <TabsList aria-label={t('sa.adm.tabsLabel')} className="mb-4 w-full max-w-full justify-start overflow-x-auto overflow-y-hidden sm:w-fit">
          <TabsTrigger value="admins">{t('sa.adm.tabAdmins')}</TabsTrigger>
          <TabsTrigger value="invitations">{t('sa.adm.tabInvitations')}</TabsTrigger>
          <TabsTrigger value="roles">{t('sa.adm.tabRoles')}</TabsTrigger>
        </TabsList>
        <TabsContent value="admins"><AdministratorsTab /></TabsContent>
        <TabsContent value="invitations"><InvitationsTab /></TabsContent>
        <TabsContent value="roles"><RolesMatrix /></TabsContent>
      </Tabs>
      <InviteSheet open={inviting} onClose={() => setInviting(false)} />
    </>
  )
}
