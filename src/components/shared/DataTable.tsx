import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, SearchX } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useT } from '@/hooks/useT'
import { cn } from '@/lib/utils'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { FilterSelect } from './FilterSelect'
import { TablePagination } from './TablePagination'

export interface Column<T> {
  key: string
  header: string
  cell: (row: T) => ReactNode
  /** When set the header is a sort toggle that reports this key. */
  sortKey?: string
  className?: string
}
export interface SortState { key: string; dir: 'asc' | 'desc' }

interface Props<T> {
  columns: Column<T>[]
  rows: T[] | undefined
  rowKey: (row: T) => string
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  sort?: SortState
  onSort?: (s: SortState) => void
  onRowClick?: (row: T) => void
  rowLabel?: (row: T) => string
  /** Row action menu; rendered in the last column and the card corner. */
  actions?: (row: T) => ReactNode
  filtered: boolean
  onClearFilters: () => void
  emptyTitle: string
  emptyDescription: string
  emptyAction?: ReactNode
  pagination?: { page: number; pageSize: number; total: number; onPageChange: (p: number) => void }
  skeletonRows?: number
  /** Extra classes for one row, desktop and phone (e.g. dim suspended rows). */
  rowClassName?: (row: T) => string | undefined
}

export function DataTable<T>({
  columns, rows, rowKey, isLoading, isError, onRetry, sort, onSort, onRowClick, rowLabel, actions, filtered, onClearFilters,
  emptyTitle, emptyDescription, emptyAction, pagination, skeletonRows = 8, rowClassName,
}: Props<T>) {
  const { t } = useT()
  const sortable = columns.filter((c) => c.sortKey)
  const toggle = (key: string) => onSort?.({ key, dir: sort?.key === key && sort.dir === 'asc' ? 'desc' : sort?.key === key ? 'asc' : key === 'name' ? 'asc' : 'desc' })
  const [titleCol, ...restCols] = columns

  if (isError) return <ErrorState onRetry={onRetry} />

  if (isLoading || !rows) {
    return (
      <>
        <div className="hidden overflow-hidden rounded-xl border bg-card md:block" aria-busy="true">
          <div className="flex gap-4 border-b p-3">
            {columns.map((c) => <Skeleton key={c.key} className="h-4 flex-1" />)}
          </div>
          {Array.from({ length: skeletonRows }, (_, i) => (
            <div key={i} className="flex items-center gap-4 border-b p-3 last:border-0">
              {columns.map((c, ci) => <Skeleton key={c.key} className={cn('h-5 flex-1', ci === 0 && 'h-8')} />)}
            </div>
          ))}
        </div>
        <div className="space-y-2 md:hidden" aria-busy="true">
          {Array.from({ length: Math.min(skeletonRows, 5) }, (_, i) => <Skeleton key={i} className="h-28 w-full rounded-xl" />)}
        </div>
      </>
    )
  }

  if (rows.length === 0) {
    return filtered ? (
      <EmptyState
        icon={SearchX}
        title={t('sa.table.noResults')}
        description={t('sa.table.noResultsHint')}
        action={<Button variant="outline" onClick={onClearFilters}>{t('sa.table.clearFilters')}</Button>}
      />
    ) : (
      <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
    )
  }

  const onKey = (e: React.KeyboardEvent, row: T) => {
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      onRowClick?.(row)
    }
  }

  return (
    <>
      {sortable.length > 0 && onSort && (
        <div className="mb-3 flex items-center gap-2 md:hidden">
          <FilterSelect
            label={t('sa.table.sortBy')}
            value={sort?.key ?? ''}
            onChange={(k) => onSort({ key: k, dir: sort?.dir ?? 'desc' })}
            options={sortable.map((c) => ({ value: c.sortKey!, label: c.header }))}
            className="flex-1"
          />
          <Button variant="outline" size="icon" aria-label={t('sa.table.toggleDirection')} onClick={() => sort && onSort({ key: sort.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' })}>
            {sort?.dir === 'asc' ? <ArrowUp /> : <ArrowDown />}
          </Button>
        </div>
      )}

      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => {
                const active = !!c.sortKey && sort?.key === c.sortKey
                return (
                  <TableHead key={c.key} className={c.className} aria-sort={c.sortKey ? (active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}>
                    {c.sortKey && onSort ? (
                      <button type="button" className="-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none" onClick={() => toggle(c.sortKey!)}>
                        {c.header}
                        {active ? (sort!.dir === 'asc' ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />) : <ArrowUpDown className="size-3.5 opacity-50" aria-hidden />}
                      </button>
                    ) : c.header}
                  </TableHead>
                )
              })}
              {(actions || onRowClick) && <TableHead className="w-px"><span className="sr-only">{t('sa.table.actions')}</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={rowKey(row)}
                className={cn(onRowClick && 'cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none', rowClassName?.(row))}
                tabIndex={onRowClick ? 0 : undefined}
                aria-label={onRowClick ? rowLabel?.(row) : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => onKey(e, row) : undefined}
              >
                {columns.map((c) => <TableCell key={c.key} className={c.className}>{c.cell(row)}</TableCell>)}
                {actions ? <TableCell onClick={(e) => e.stopPropagation()}>{actions(row)}</TableCell> : onRowClick && <TableCell className="w-px text-muted-foreground"><ChevronRight className="size-4" aria-hidden /></TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="space-y-2 md:hidden">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            className={cn('rounded-xl border bg-card p-3', onRowClick && 'cursor-pointer', rowClassName?.(row))}
            tabIndex={onRowClick ? 0 : undefined}
            aria-label={onRowClick ? rowLabel?.(row) : undefined}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            onKeyDown={onRowClick ? (e) => onKey(e, row) : undefined}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">{titleCol.cell(row)}</div>
              {actions && <div onClick={(e) => e.stopPropagation()}>{actions(row)}</div>}
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
              {restCols.map((c) => (
                <div key={c.key} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{c.header}</dt>
                  <dd className="truncate">{c.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      {pagination && pagination.total > 0 && <TablePagination {...pagination} />}
    </>
  )
}
