import { Checkbox } from '@/components/ui/checkbox'
import { useT } from '@/hooks/useT'
import { PLATFORM_GROUPS, RESTAURANT_GROUPS, permDescKey, permLabelKey, type Scope } from './labels'

interface Props {
  scope: Scope
  value: string[]
  onChange: (v: string[]) => void
  /** Permissions that come with the role (shown checked + locked). */
  defaults: readonly string[]
  /** Permissions the current actor may add (they hold them). Others cannot be newly checked. */
  grantable: readonly string[]
  disabled?: boolean
  idPrefix: string
}

export function PermissionChecklist({ scope, value, onChange, defaults, grantable, disabled, idPrefix }: Props) {
  const { t } = useT()
  const groups: { label: Parameters<typeof t>[0]; perms: readonly string[] }[] = scope === 'platform' ? PLATFORM_GROUPS : RESTAURANT_GROUPS
  const toggle = (p: string, on: boolean) => onChange(on ? [...new Set([...value, p])] : value.filter((x) => x !== p))
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <fieldset key={g.label} className="space-y-1">
          <legend className="pb-1 text-xs font-medium text-muted-foreground">{t(g.label)}</legend>
          {g.perms.map((p) => {
            const isDefault = defaults.includes(p)
            const checked = isDefault || value.includes(p)
            const blocked = !checked && !grantable.includes(p)
            const locked = isDefault || !!disabled || blocked
            const id = `${idPrefix}-${scope}-${p}`
            return (
              <div key={p} className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted">
                <Checkbox id={id} checked={checked} disabled={locked} onCheckedChange={(c) => toggle(p, !!c)} className="mt-0.5" />
                <label htmlFor={id} className={`min-w-0 flex-1 ${locked && !checked ? 'opacity-60' : ''}`}>
                  <span className="block text-sm font-medium">
                    {t(permLabelKey(scope, p))}
                    {isDefault && <span className="ml-2 text-xs font-normal text-muted-foreground">{t('sa.adm.byRole')}</span>}
                    {blocked && <span className="ml-2 text-xs font-normal text-muted-foreground">{t('sa.adm.notHeld')}</span>}
                  </span>
                  <span className="block text-xs text-muted-foreground">{t(permDescKey(scope, p))}</span>
                </label>
              </div>
            )
          })}
        </fieldset>
      ))}
    </div>
  )
}
