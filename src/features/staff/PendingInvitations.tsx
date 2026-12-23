import { Ban, MailPlus, MoreHorizontal, Send } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { Panel } from '@/components/shared/Panel'
import { QueryError } from '@/components/shared/QueryError'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useResendInvitation, useRevokeInvitation, type useInvitations } from '@/features/administrators/hooks'
import { InviteLinkPanel } from '@/features/administrators/InviteLinkPanel'
import { canInviteRole, type Actor } from '@/features/administrators/permissions'
import { useT } from '@/hooks/useT'
import type { InvitationListItem } from '@/services/types'

export function PendingInvitations({ query, items, actor }: { query: ReturnType<typeof useInvitations>; items: InvitationListItem[]; actor: Actor | null }) {
  const { t, formatDate } = useT()
  const resend = useResendInvitation()
  const revoke = useRevokeInvitation()
  const [revokeRow, setRevokeRow] = useState<InvitationListItem | null>(null)
  const [resendRow, setResendRow] = useState<InvitationListItem | null>(null)
  const [link, setLink] = useState<{ url: string; email: string } | null>(null)

  return (
    <Panel title={t('dr.staff.pendingTitle')} flush>
      {query.error ? <div className="px-4 pb-4"><QueryError error={query.error} onRetry={() => query.refetch()} /></div>
        : query.isLoading ? <div className="space-y-2 px-4 pb-4 sm:px-5" aria-busy="true"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
        : items.length === 0 ? <p className="border-t px-4 py-4 text-sm text-muted-foreground sm:px-5">{t('dr.staff.noPending')}</p>
        : (
          <ul className="divide-y border-t">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-2 py-3 pr-2 pl-4 sm:pl-5">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium break-all">{i.email}</div>
                  <div className="text-caption text-muted-foreground">{t(`roles.${i.role}`)} · {t('dr.staff.expires', { date: formatDate(i.expires_at) })}</div>
                </div>
                {actor && canInviteRole(actor, i.role, i.restaurant_id) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-muted" aria-label={t('sa.table.rowActions', { name: i.email })}>
                      <MoreHorizontal className="size-4" aria-hidden />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setResendRow(i)}><Send /> {t('sa.adm.actResend')}</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setRevokeRow(i)}><Ban /> {t('sa.adm.actRevoke')}</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            ))}
          </ul>
        )}
      <ConfirmDialog
        open={!!revokeRow} onOpenChange={(o) => { if (!o) setRevokeRow(null) }}
        title={t('sa.adm.revokeTitle', { email: revokeRow?.email ?? '' })} description={t('sa.adm.revokeText')} confirmLabel={t('sa.adm.actRevoke')} destructive
        onConfirm={() => revoke.mutateAsync(revokeRow!.id)}
      />
      <ConfirmDialog
        open={!!resendRow} onOpenChange={(o) => { if (!o) setResendRow(null) }}
        title={t('sa.adm.resendConfirmTitle')} description={t('sa.adm.resendConfirmText')} confirmLabel={t('sa.adm.actResend')}
        onConfirm={async () => {
          const r = await resend.mutateAsync(resendRow!.id)
          setLink({ url: r.inviteUrl, email: r.invitation.email })
        }}
      />
      <Dialog open={!!link} onOpenChange={(o) => { if (!o) setLink(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><MailPlus className="size-4" aria-hidden /> {t('sa.adm.resendTitle', { email: link?.email ?? '' })}</DialogTitle>
            <DialogDescription>{t('sa.adm.resendText')}</DialogDescription>
          </DialogHeader>
          {link && <InviteLinkPanel url={link.url} email={link.email} onDone={() => setLink(null)} />}
        </DialogContent>
      </Dialog>
    </Panel>
  )
}
