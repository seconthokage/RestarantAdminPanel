import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useT } from '@/hooks/useT'
import { contrastRatio, HEX_RE } from '@/lib/color'
import { cn } from '@/lib/utils'
import type { Restaurant } from '@/types/db'
import { BrandingPreview } from './BrandingPreview'
import { useSaveBranding } from './hooks'
import { ImageUploader } from './ImageUploader'
import { SaveBar, useDirtyReport, type OnDirty } from './SaveBar'

function ColorField({ id, label, value, onChange, disabled }: { id: string; label: string; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const { t } = useT()
  const valid = HEX_RE.test(value)
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={label} value={valid ? value.toLowerCase() : '#000000'} disabled={disabled} onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-9 w-12 shrink-0 pointer-coarse:h-11 cursor-pointer rounded-lg border bg-transparent p-1 disabled:cursor-not-allowed" />
        <Input id={id} value={value} disabled={disabled} maxLength={7} spellCheck={false} aria-label={`${label}: ${t('r.settings.branding.hex')}`} aria-invalid={!valid}
          onChange={(e) => onChange(e.target.value.trim().toUpperCase())} className="w-32 font-mono" />
      </div>
      {!valid && <p className="text-sm text-destructive">{t('r.v.colorInvalid')}</p>}
    </div>
  )
}

export function BrandingTab({ restaurant: r, canEdit, canProfile, onDirty }: { restaurant: Restaurant; canEdit: boolean; canProfile: boolean; onDirty?: OnDirty }) {
  const { t } = useT()
  const save = useSaveBranding()
  const [logo, setLogo] = useState(r.logo_url)
  const [cover, setCover] = useState(r.cover_image_url)
  const [primary, setPrimary] = useState(r.primary_color)
  const [secondary, setSecondary] = useState(r.secondary_color)
  const [remove, setRemove] = useState<'logo' | 'cover' | null>(null)

  const valid = HEX_RE.test(primary) && HEX_RE.test(secondary)
  const dirty = logo !== r.logo_url || cover !== r.cover_image_url || primary !== r.primary_color || secondary !== r.secondary_color
  useDirtyReport(dirty, onDirty)
  const ratio = HEX_RE.test(primary) ? contrastRatio('#FFFFFF', primary) : null
  const reset = () => { setLogo(r.logo_url); setCover(r.cover_image_url); setPrimary(r.primary_color); setSecondary(r.secondary_color) }

  const submit = async () => {
    try {
      await save.mutateAsync({
        logo: logo !== r.logo_url ? logo : undefined,
        cover: cover !== r.cover_image_url ? cover : undefined,
        primary_color: primary !== r.primary_color ? primary : undefined,
        secondary_color: secondary !== r.secondary_color ? secondary : undefined,
      })
    } catch { /* toast shown by the mutation */ }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">
          {t('r.settings.branding.text')}{' '}
          {canProfile && <Link to="?tab=profile" className="font-medium text-foreground underline underline-offset-4">{t('r.settings.branding.goProfile')}</Link>}
        </p>
        <ImageUploader kind="logo" label={t('r.settings.branding.logo')} hint={t('r.settings.branding.logoHint')} value={logo} onChange={setLogo} onRemove={() => setRemove('logo')} disabled={!canEdit} />
        <ImageUploader kind="cover" label={t('r.settings.branding.cover')} hint={t('r.settings.branding.coverHint')} value={cover} onChange={setCover} onRemove={() => setRemove('cover')} disabled={!canEdit} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField id="brand-primary" label={t('r.settings.branding.primary')} value={primary} onChange={setPrimary} disabled={!canEdit} />
          <ColorField id="brand-secondary" label={t('r.settings.branding.secondary')} value={secondary} onChange={setSecondary} disabled={!canEdit} />
        </div>
        {ratio !== null && (
          <div className={cn('rounded-lg border p-3 text-sm', ratio < 4.5 ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'text-muted-foreground')} role={ratio < 4.5 ? 'alert' : undefined}>
            <div className="tnum font-medium">{t('r.settings.branding.contrast', { ratio: ratio.toFixed(2) })}</div>
            <div>{ratio < 4.5 ? t('r.settings.branding.contrastLow') : t('r.settings.branding.contrastOk')}</div>
          </div>
        )}
        <SaveBar dirty={dirty} pending={save.isPending} disabled={!canEdit || !valid} onReset={reset} onSave={submit} />
      </div>
      <div className="order-first space-y-2 lg:sticky lg:top-20 lg:order-none lg:self-start">
        <h2 className="text-title">{t('r.settings.branding.preview')}</h2>
        <BrandingPreview restaurant={r} logo={logo} cover={cover} primary={HEX_RE.test(primary) ? primary : r.primary_color} secondary={HEX_RE.test(secondary) ? secondary : r.secondary_color} />
        <p className="text-caption text-muted-foreground">{t('r.settings.branding.previewHint')}</p>
      </div>
      <ConfirmDialog
        open={!!remove} onOpenChange={(o) => { if (!o) setRemove(null) }} destructive
        title={t('r.settings.branding.removeTitle')} description={t('r.settings.branding.removeText')} confirmLabel={t('r.img.remove')}
        onConfirm={() => { if (remove === 'logo') setLogo(null); else setCover(null) }}
      />
    </div>
  )
}
