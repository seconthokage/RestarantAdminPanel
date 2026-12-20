import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Native radio styled as a 44px+ choice button. Keyboard and screen readers work as for any radio group. */
export function Choice({ children, className, ...input }: { children: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cn('relative block', input.disabled && 'opacity-50', className)}>
      <input type="radio" className="peer sr-only" {...input} />
      <span className="flex min-h-11 items-center justify-center rounded-xl border border-input bg-card px-4 text-sm font-medium peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
        {children}
      </span>
    </label>
  )
}
