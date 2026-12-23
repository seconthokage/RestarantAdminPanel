import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { Panel } from '@/components/shared/Panel'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/hooks/useT'
import type { TKey } from '@/lib/i18n'
import type { Restaurant } from '@/types/db'
import { useUpdateRestaurant } from './hooks'
import { SaveBar, useDirtyReport, type OnDirty } from './SaveBar'
import { profileSchema, SOCIALS, toSocialLinks, type ProfileValues } from './schemas'

export function ProfileTab({ restaurant: r, canEdit, onDirty }: { restaurant: Restaurant; canEdit: boolean; onDirty?: OnDirty }) {
  const { t } = useT()
  const update = useUpdateRestaurant()
  const schema = useMemo(() => profileSchema((c) => t(`r.v.${c}` as TKey)), [t])
  const form = useForm<ProfileValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: r.name, slug: r.slug, description: r.description, address: r.address, phone: r.phone, email: r.email,
      instagram: r.social_links.instagram ?? '', telegram: r.social_links.telegram ?? '', facebook: r.social_links.facebook ?? '',
    },
  })
  const { errors, isDirty } = form.formState
  useDirtyReport(isDirty, onDirty)
  const slugChanged = form.watch('slug').trim() !== r.slug

  const submit = form.handleSubmit(async (v) => {
    try {
      await update.mutateAsync({ name: v.name, slug: v.slug, description: v.description, address: v.address, phone: v.phone, email: v.email, social_links: toSocialLinks(v) })
      form.reset(v)
    } catch { /* toast shown by the mutation */ }
  })

  const field = (name: keyof ProfileValues, label: string, extra?: { type?: string; hint?: string }) => (
    <div className="space-y-1.5">
      <Label htmlFor={`p-${name}`}>{label}</Label>
      <Input id={`p-${name}`} type={extra?.type} disabled={!canEdit} aria-invalid={!!errors[name]} autoComplete="off" {...form.register(name)} />
      {extra?.hint && <p className="text-xs text-muted-foreground">{extra.hint}</p>}
      {errors[name] && <p className="text-sm text-destructive">{errors[name]?.message}</p>}
    </div>
  )

  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-4">
      <Panel title={t('dr.settings.basics')}>
        <div className="space-y-4">
          {field('name', t('r.settings.profile.name'))}
          {field('slug', t('r.settings.profile.slug'), { hint: t('r.settings.profile.slugHint', { slug: form.watch('slug') || '…' }) })}
          {slugChanged && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{t('r.settings.profile.slugWarn')}</p>}
          <div className="space-y-1.5">
            <Label htmlFor="p-description">{t('r.settings.profile.description')}</Label>
            <Textarea id="p-description" rows={3} disabled={!canEdit} aria-invalid={!!errors.description} {...form.register('description')} />
            {errors.description && <p className="text-sm text-destructive">{errors.description.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-currency">{t('r.settings.profile.currency')}</Label>
            <Input id="p-currency" value={t('r.settings.profile.currencyValue')} readOnly disabled />
          </div>
        </div>
      </Panel>
      <Panel title={t('dr.settings.contacts')}>
        <div className="space-y-4">
          {field('address', t('r.settings.profile.address'))}
          <div className="grid gap-4 sm:grid-cols-2">
            {field('phone', t('r.settings.profile.phone'), { type: 'tel' })}
            {field('email', t('r.settings.profile.email'), { type: 'email' })}
          </div>
        </div>
      </Panel>
      <Panel title={t('r.settings.profile.social')}>
        <div className="space-y-4">{SOCIALS.map((s) => <div key={s}>{field(s, t(`r.settings.profile.${s}`))}</div>)}</div>
      </Panel>
      <SaveBar dirty={isDirty} pending={update.isPending} disabled={!canEdit} onReset={() => form.reset()} />
    </form>
  )
}
