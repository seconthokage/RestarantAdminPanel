import { Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useT } from '@/hooks/useT'

/** Label + password input with a show/hide toggle + error line. Spread react-hook-form's `register(...)` onto it. */
export function PasswordField({ id, label, error, ...rest }: { id: string; label: string; error?: string } & Omit<ComponentProps<'input'>, 'type' | 'id'>) {
  const { t } = useT()
  const [show, setShow] = useState(false)
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input id={id} type={show ? 'text' : 'password'} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} {...rest} />
        <Button type="button" variant="outline" size="icon" aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')} aria-pressed={show} onClick={() => setShow((s) => !s)}>
          {show ? <EyeOff /> : <Eye />}
        </Button>
      </div>
      {error && <p id={`${id}-err`} role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
