import { Ban, MailPlus, MoreHorizontal, Send } from 'lucide-react'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTable, type Column } from '@/components/shared/DataTable'
import { DataTableToolbar } from '@/components/shared/DataTableToolbar'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useListParams } from '@/hooks/useListParams'
import { useT } from '@/hooks/useT'
import { COMPACT_LIST } from '@/features/users/compactList'
import type { InvitationListItem, InvitationStatus } from '@/services/types'
import { useInvitations, useResendInvitation, useRevokeInvitation, usePermissions } from './hooks'
import { InviteLinkPanel } from './InviteLinkPanel'
import { canInviteRole } from './permissions'

const DEFAULTS = { q: '', status: 'all' }
const PAGE_SIZE = 10
const STATUSES: InvitationStatus[] = ['pending', 'accepted', 'revoked', 'expired']

export function InvitationsTab() {
  const { t, formatDate } = useT()
  const { actor } = usePermissions()
  const { values, page, set, setPage, clear, resetKey, isFiltered } = useListParams(DEFAULTS)
  const { data, isLoading, isError, refetch } = useInvitations({ search: values.q, status: values.status as 'all', page, pageSize: PAGE_SIZE })
  const resend = useResendInvitation()
  const revoke = useRevokeInvitation()
  const [revokeRow, setRevokeRow] = useState<InvitationListItem | null>(null)
  const [resendRow, setResendRow] = useState<InvitationListItem | null>(null)
  const [link, setLink] = useState<{ url: string; email: string } | null>(null)

  const phone = (label: string) => <span className="md:hidden">{label}: </span>
  const columns: Column<InvitationListItem>[] = [
    { key: 'email', header: t('sa.adm.email'), cell: (i) => <span className="break-all font-semibold">{i.email}</span> },
    { key: 'status', header: t('sa.colStatus'), cell: (i) => <StatusBadge status={i.status} /> },
    { key: 'role', header: t('sa.users.colRole'), cell: (i) => (
      <div className="min-w-0">
        <div className="font-medium">{t(`roles.${i.role}`)}</div>
        {i.restaurant_name && <div className="truncate text-caption text-muted-foreground">{i.restaurant_name}</div>}
      </div>
    ) },
    { key: 'by', header: t('sa.adm.colInvitedBy'), className: 'hidden xl:table-cell', cell: (i) => <span className="text-muted-foreground">{phone(t('sa.adm.colInvitedBy'))}{i.invited_by_name}</span> },
    { key: 'created', header: t('sa.adm.colInvited'), className: 'hidden tnum xl:table-cell', cell: (i) => <span className="tnum text-muted-foreground">{phone(t('sa.adm.colInvited'))}{formatDate(i.created_at)}</span> },
    { key: 'expires', header: t('sa.adm.colExpires'), className: 'tnum', cell: (i) => <span className="tnum text-muted-foreground">{phone(t('sa.adm.colExpires'))}{formatDate(i.expires_at)}</span> },
  ]

  return (
    <>
      <DataTableToolbar key={resetKey} defaultValue={values.q} onSearchChange={(q) => set({ q })} placeholder={t('sa.adm.invitationsSearch')}>
        <FilterSelect label={t('sa.filters.status')} value={values.status} onChange={(status) => set({ status })}
          className="min-w-0 flex-1 sm:w-48 sm:flex-none"
          options={[{ value: 'all', label: t('sa.filters.allStatuses') }, ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]} />
      </DataTableToolbar>
      <div className={COMPACT_LIST}>
        <DataTable
          columns={columns} rows={data?.items} rowKey={(i) => i.id} isLoading={isLoading} isError={isError} onRetry={() => refetch()}
          filtered={isFiltered} onClearFilters={() => clear(['tab'])}
          emptyTitle={t('sa.adm.invitationsEmptyTitle')} emptyDescription={t('sa.adm.invitationsEmptyText')}
          pagination={{ page, pageSize: PAGE_SIZE, total: data?.total ?? 0, onPageChange: setPage }}
          actions={(i) => i.status === 'pending' && actor && canInviteRole(actor, i.role, i.restaurant_id) ? (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex size-9 items-center justify-center rounded-lg hover:bg-muted" aria-label={t('sa.table.rowActions', { name: i.email })}>
                <MoreHorizontal className="size-4" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setResendRow(i)}><Send /> {t('sa.adm.actResend')}</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setRevokeRow(i)}><Ban /> {t('sa.adm.actRevoke')}</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        />
      </div>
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
    </>
  )
}
