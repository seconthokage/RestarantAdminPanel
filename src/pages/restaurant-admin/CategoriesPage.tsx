import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowDown, ArrowUp, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { FilterSelect } from '@/components/shared/FilterSelect'
import { Gate } from '@/components/shared/Gate'
import { PageHeader } from '@/components/shared/PageHeader'
import { Panel } from '@/components/shared/Panel'
import { QueryError } from '@/components/shared/QueryError'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import type { TKey } from '@/lib/i18n'
import {
  useCategories, useCreateCategory, useDeleteCategory, useMoveCategory, useProducts, useRestaurantPerms, useUpdateCategory,
} from '@/features/restaurant/hooks'
import { categorySchema } from '@/features/restaurant/schemas'
import type { Category } from '@/types/db'

function NameDialog({ target, onClose }: { target: Category | 'new' | null; onClose: () => void }) {
  const { t } = useT()
  const create = useCreateCategory()
  const update = useUpdateCategory()
  const schema = useMemo(() => categorySchema((c) => t(`r.v.${c}` as TKey)).pick({ name: true }), [t])
  const form = useForm<{ name: string }>({ resolver: zodResolver(schema), values: { name: target && target !== 'new' ? target.name : '' } })
  const pending = create.isPending || update.isPending
  const submit = form.handleSubmit(async (v) => {
    try {
      if (target === 'new') await create.mutateAsync({ name: v.name, is_active: true })
      else if (target) await update.mutateAsync({ id: target.id, patch: { name: v.name } })
      onClose()
    } catch { /* toast shown by the mutation */ }
  })
  return (
    <Dialog open={!!target} onOpenChange={(o) => { if (!o && !pending) onClose() }}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader><DialogTitle>{target === 'new' ? t('r.cats.createTitle') : t('r.cats.renameTitle')}</DialogTitle></DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="cat-name">{t('r.cats.name')}</Label>
            <Input id="cat-name" autoFocus autoComplete="off" aria-invalid={!!form.formState.errors.name} {...form.register('name')} />
            {form.formState.errors.name && <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={pending}>{pending ? t('sa.saving') : t('sa.save')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function MoveDialog({ cat, others, count, onClose }: { cat: Category | null; others: Category[]; count: number; onClose: () => void }) {
  const { t } = useT()
  const del = useDeleteCategory()
  const [to, setTo] = useState('')
  const target = to || others[0]?.id || ''
  return (
    <Dialog open={!!cat} onOpenChange={(o) => { if (!o && !del.isPending) onClose() }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t('r.cats.blockedTitle', { name: cat?.name ?? '' })}</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{t('r.cats.blockedText')} ({t('r.cats.products', { n: count })})</p>
        {others.length === 0 ? (
          <p className="rounded-lg bg-muted p-3 text-sm">{t('r.cats.noTarget')}</p>
        ) : (
          <div className="space-y-1.5">
            <Label>{t('r.cats.moveTo')}</Label>
            <FilterSelect className="w-full" label={t('r.cats.moveTo')} value={target} onChange={setTo} options={others.map((c) => ({ value: c.id, label: c.name }))} />
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={del.isPending} onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="button" variant="destructive" disabled={!others.length || del.isPending}
            onClick={async () => { try { await del.mutateAsync({ id: cat!.id, moveTo: target }); onClose() } catch { /* toast shown */ } }}>
            {t('r.cats.moveAndDelete')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function CategoriesPage() {
  const { t } = useT()
  const { can } = useRestaurantPerms()
  const manage = can('categories.manage')
  const cats = useCategories()
  const products = useProducts()
  const update = useUpdateCategory(true)
  const move = useMoveCategory()
  const del = useDeleteCategory()
  const [edit, setEdit] = useState<Category | 'new' | null>(null)
  const [confirm, setConfirm] = useState<Category | null>(null)
  const [blocked, setBlocked] = useState<Category | null>(null)

  const counts = useMemo(() => {
    const m = new Map<string, { all: number; available: number }>()
    for (const p of products.data ?? []) {
      const n = m.get(p.category_id) ?? { all: 0, available: 0 }
      n.all++
      if (p.is_available) n.available++
      m.set(p.category_id, n)
    }
    return m
  }, [products.data])
  const countOf = (id: string) => counts.get(id)?.all ?? 0

  const head = (
    <PageHeader title={t('rnav.categories')} description={t('dr.cats.hint')} actions={<Gate allowed={manage}><Button onClick={() => setEdit('new')}><Plus /> {t('r.cats.add')}</Button></Gate>} />
  )
  if (cats.error) return <>{head}<QueryError error={cats.error} onRetry={() => cats.refetch()} /></>
  if (cats.isLoading || !cats.data) return <>{head}<div className="space-y-2" aria-busy="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div></>
  const list = cats.data
  // Same rule as the public menu: active sections that have at least one available dish.
  const guest = list.filter((c) => c.is_active && (counts.get(c.id)?.available ?? 0) > 0)

  return (
    <>
      {head}
      {list.length === 0 ? (
        <EmptyState icon={Tags} title={t('r.cats.emptyTitle')} description={t('r.cats.emptyText')} action={manage ? <Button onClick={() => setEdit('new')}><Plus /> {t('r.cats.add')}</Button> : undefined} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <Card className="gap-0 py-0">
            <ol className="divide-y">
              {list.map((c, i) => {
                const total = countOf(c.id)
                const off = total - (counts.get(c.id)?.available ?? 0)
                return (
                  <li key={c.id} className={cn('flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-5', !c.is_active && 'bg-sunken')}>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span aria-hidden className={cn('tnum flex size-8 shrink-0 items-center justify-center rounded-lg border text-label', c.is_active ? 'text-primary-text' : 'text-muted-foreground')}>{i + 1}</span>
                      <div className="min-w-0">
                        <h2 className={cn('text-title [overflow-wrap:anywhere]', !c.is_active && 'text-muted-foreground')}>{c.name}</h2>
                        <p className="tnum text-caption text-muted-foreground">{t('r.cats.products', { n: total })}{off > 0 && ` · ${t('dr.cats.unavailable', { n: off })}`}</p>
                        {products.data && c.is_active && total - off === 0 && <p className="text-caption text-warning">{t('dr.cats.noDishes')}</p>}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="flex min-h-11 items-center gap-2.5 text-label sm:w-32">
                        <Switch checked={c.is_active} disabled={!manage || update.isPending} aria-label={`${c.name}: ${t('r.cats.active')}`} onCheckedChange={(v) => update.mutate({ id: c.id, patch: { is_active: v } })} />
                        <span className={c.is_active ? '' : 'text-muted-foreground'}>{c.is_active ? t('dr.cats.shown') : t('dr.cats.hidden')}</span>
                      </label>
                      <div className="flex items-center">
                        <Button variant="ghost" size="icon" disabled={!manage || i === 0 || move.isPending} aria-label={`${c.name}: ${t('r.cats.up')}`} onClick={() => move.mutate({ id: c.id, direction: 'up' })}><ArrowUp /></Button>
                        <Button variant="ghost" size="icon" disabled={!manage || i === list.length - 1 || move.isPending} aria-label={`${c.name}: ${t('r.cats.down')}`} onClick={() => move.mutate({ id: c.id, direction: 'down' })}><ArrowDown /></Button>
                        <Button variant="ghost" size="icon" disabled={!manage} aria-label={`${c.name}: ${t('r.edit')}`} onClick={() => setEdit(c)}><Pencil /></Button>
                        <Button variant="ghost" size="icon" disabled={!manage} aria-label={`${c.name}: ${t('r.delete')}`} onClick={() => (countOf(c.id) > 0 ? setBlocked(c) : setConfirm(c))}><Trash2 /></Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          </Card>
          {products.data && (
            <Panel title={t('dr.cats.guestTitle')} description={t('dr.cats.guestHint')} className="lg:sticky lg:top-20">
              {guest.length === 0 ? <p className="text-sm text-muted-foreground">{t('dr.cats.guestEmpty')}</p> : (
                <ul className="flex flex-wrap gap-1.5">
                  {guest.map((c, i) => (
                    <li key={c.id} className={cn('rounded-full px-3 py-1.5 text-label [overflow-wrap:anywhere]', i === 0 ? 'bg-accent text-accent-foreground' : 'border')}>{c.name}</li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      )}
      <NameDialog key={typeof edit === 'object' && edit ? edit.id : edit ?? 'x'} target={edit} onClose={() => setEdit(null)} />
      <MoveDialog key={blocked?.id ?? 'x'} cat={blocked} others={list.filter((c) => c.id !== blocked?.id)} count={blocked ? countOf(blocked.id) : 0} onClose={() => setBlocked(null)} />
      <ConfirmDialog
        open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null) }} destructive
        title={t('r.cats.deleteTitle', { name: confirm?.name ?? '' })} description={t('r.cats.deleteText')} confirmLabel={t('r.delete')}
        onConfirm={() => del.mutateAsync({ id: confirm!.id })}
      />
    </>
  )
}
