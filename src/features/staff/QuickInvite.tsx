import { zodResolver } from '@hookform/resolvers/zod'
import { MailPlus, Send } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm, type Resolver } from 'react-hook-form'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { Panel } from '@/components/shared/Panel'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useInviteAdministrator } from '@/features/administrators/hooks'
import { InviteLinkPanel } from '@/features/administrators/InviteLinkPanel'
import { invitableRoles } from '@/features/administrators/InviteSheet'
import { ROLE_DEFAULTS, type Actor } from '@/features/administrators/permissions'
import { inviteSchema } from '@/features/administrators/schemas'
import { useT } from '@/hooks/useT'
import type { TKey } from '@/lib/i18n'
import type { InvitableRole } from '@/types/db'

interface FV { email: string; role: InvitableRole | ''; restaurantId: string; permissions: string[] }

/** Email + role only; role-default permissions, same schema and mutation as the full invite sheet. */
export function QuickInvite({ actor, restaurantId }: { actor: Actor; restaurantId: string }) {
  const { t } = useT()
  const invite = useInviteAdministrator()
  const [result, setResult] = useState<{ url: string; email: string } | null>(null)
  const form = useForm<FV>({
    resolver: zodResolver(inviteSchema((c) => t(`sa.adm.v.${c}` as TKey))) as unknown as Resolver<FV>,
    defaultValues: { email: '', role: '', restaurantId, permissions: [] },
  })
  const { errors } = form.formState
  const submit = form.handleSubmit(async (v) => {
    const role = v.role as InvitableRole
    try {
      const r = await invite.mutateAsync({ email: v.email, role, restaurantId, permissions: [...ROLE_DEFAULTS[role]] })
      setResult({ url: r.inviteUrl, email: r.invitation.email })
      form.reset({ email: '', role: '', restaurantId, permissions: [] })
    } catch { /* toast shown by the mutation */ }
  })

  return (
    <Panel title={t('dr.staff.quickTitle')} description={t('dr.staff.quickHint')}>
      <form onSubmit={submit} noValidate className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="quick-email">{t('sa.adm.email')}</Label>
          <Input id="quick-email" type="email" autoComplete="off" aria-invalid={!!errors.email} {...form.register('email')} />
          {errors.email && <p className="text-sm text-destructive" role="alert">{errors.email.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label>{t('sa.adm.role')}</Label>
          <Controller control={form.control} name="role" render={({ field }) => (
            <FilterSelect className="w-full" label={t('sa.adm.role')} value={field.value} onChange={field.onChange}
              options={[{ value: '', label: t('sa.adm.rolePlaceholder') }, ...invitableRoles(actor, restaurantId).map((r) => ({ value: r, label: t(`roles.${r}`) }))]} />
          )} />
          {errors.role && <p className="text-sm text-destructive" role="alert">{errors.role.message}</p>}
        </div>
        <Button type="submit" variant="outline" className="w-full" disabled={invite.isPending}><Send /> {invite.isPending ? t('sa.adm.creating') : t('sa.adm.submitInvite')}</Button>
      </form>
      <Dialog open={!!result} onOpenChange={(o) => { if (!o) setResult(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle className="flex items-center gap-2"><MailPlus className="size-4" aria-hidden /> {t('sa.adm.inviteTitle')}</DialogTitle></DialogHeader>
          {result && <InviteLinkPanel url={result.url} email={result.email} onDone={() => setResult(null)} />}
        </DialogContent>
      </Dialog>
    </Panel>
  )
}
