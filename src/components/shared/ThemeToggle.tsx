import { Moon, Sun } from 'lucide-react'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { useAdminTheme, type AdminTheme } from './useAdminTheme'

const options: { value: AdminTheme; icon: typeof Sun }[] = [{ value: 'dark', icon: Moon }, { value: 'light', icon: Sun }]

/** Two-state segmented control. Place it in the sidebar footer or the top bar. */
export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useT()
  const { theme, setTheme } = useAdminTheme()
  return (
    <div role="radiogroup" aria-label={t('d.theme.label')} className={cn('inline-flex rounded-lg bg-muted p-0.5', className)}>
      {options.map(({ value, icon: Icon }) => (
        <button
          key={value} type="button" role="radio" aria-checked={theme === value} onClick={() => setTheme(value)}
          className={cn('inline-flex min-h-8 min-w-9 items-center justify-center gap-1.5 rounded-md px-2 text-caption font-medium text-muted-foreground active:scale-95', theme === value && 'bg-card text-foreground shadow-sm')}
        >
          <Icon className="size-3.5" aria-hidden /><span className="sr-only sm:not-sr-only">{t(`d.theme.${value}`)}</span>
        </button>
      ))}
    </div>
  )
}
