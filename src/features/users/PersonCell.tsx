export function PersonCell({ name, email }: { name: string; email: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w.slice(0, 1)).join('').toUpperCase()
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full border bg-surface-2 text-caption font-semibold text-primary-text">{initials}</span>
      <div className="min-w-0"><div className="truncate font-semibold">{name}</div><div className="truncate text-caption text-muted-foreground">{email}</div></div>
    </div>
  )
}
