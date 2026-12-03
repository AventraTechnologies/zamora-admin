import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable,
  type ColumnDef, type SortingState, type Row,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/utils/cn'
import { Skeleton } from '@/components/ui/Feedback'

export type { ColumnDef }

type Props<T> = {
  data: T[]
  columns: ColumnDef<T, any>[]
  onRowClick?: (row: T) => void
  pageSize?: number
  empty?: ReactNode
  loading?: boolean
  initialSort?: SortingState
  /** Rendering a schede sotto i 640px (alternativa allo scorrimento orizzontale) */
  mobileCard?: (row: T) => ReactNode
  minWidth?: number
  rowClassName?: (row: T) => string | undefined
  /** Cambia questa chiave per riportare la tabella alla prima pagina (es. al cambio filtri) */
  resetKey?: string
  dense?: boolean
}

export function DataTable<T>({ data, columns, onRowClick, pageSize = 12, empty, loading, initialSort = [], mobileCard, minWidth = 760, rowClassName, resetKey, dense }: Props<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSort)
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize })
  useEffect(() => setPagination((p) => ({ ...p, pageIndex: 0 })), [resetKey])

  const table = useReactTable({
    data,
    columns,
    state: { sorting, pagination },
    onSortingChange: setSorting,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  })

  // Se i dati si riducono, resta su una pagina valida
  const pageCount = table.getPageCount()
  useEffect(() => {
    if (pagination.pageIndex > 0 && pagination.pageIndex >= pageCount) setPagination((p) => ({ ...p, pageIndex: Math.max(0, pageCount - 1) }))
  }, [pageCount, pagination.pageIndex])

  const rows = table.getRowModel().rows
  const total = data.length
  const from = total ? pagination.pageIndex * pagination.pageSize + 1 : 0
  const to = Math.min(total, (pagination.pageIndex + 1) * pagination.pageSize)

  const clickProps = (row: Row<T>) =>
    onRowClick
      ? {
          onClick: (e: React.MouseEvent) => {
            if ((e.target as HTMLElement).closest('button,a,input,[data-no-row-click]')) return
            onRowClick(row.original)
          },
          onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick(row.original) },
          tabIndex: 0,
          className: 'cursor-pointer',
        }
      : {}

  const skeleton = useMemo(() => Array.from({ length: Math.min(pageSize, 8) }), [pageSize])

  return (
    <div>
      {mobileCard && (
        <div className="divide-y divide-line sm:hidden">
          {loading
            ? skeleton.map((_, i) => <div key={i} className="p-4"><Skeleton className="h-12" /></div>)
            : rows.length === 0
              ? empty
              : rows.map((r) => (
                  <div key={r.id} {...clickProps(r)} className={cn('block px-4 py-3.5 outline-none focus-visible:bg-canvas', onRowClick && 'cursor-pointer active:bg-canvas')}>
                    {mobileCard(r.original)}
                  </div>
                ))}
        </div>
      )}
      <div className={cn('scroll-thin relative overflow-x-auto', mobileCard && 'max-sm:hidden')}>
        <table className="w-full border-collapse text-left text-[13px]" style={{ minWidth }}>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line bg-canvas/70">
                {hg.headers.map((h) => {
                  const sortable = h.column.getCanSort()
                  const dir = h.column.getIsSorted()
                  const meta = h.column.columnDef.meta as { align?: 'right' | 'center'; className?: string } | undefined
                  return (
                    <th key={h.id} scope="col" aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined} className={cn('px-4 py-2.5 text-[11.5px] font-semibold tracking-wide whitespace-nowrap text-muted uppercase', meta?.align === 'right' && 'text-right', meta?.className)}>
                      {h.isPlaceholder ? null : sortable ? (
                        <button type="button" onClick={h.column.getToggleSortingHandler()} className={cn('inline-flex items-center gap-1 uppercase hover:text-ink', meta?.align === 'right' && 'flex-row-reverse')}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {dir === 'asc' ? <ArrowUp className="size-3" /> : dir === 'desc' ? <ArrowDown className="size-3" /> : <ArrowUpDown className="size-3 opacity-40" />}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading
              ? skeleton.map((_, i) => (
                  <tr key={i} className="border-b border-line last:border-0">
                    {columns.map((_, j) => <td key={j} className="px-4 py-3"><Skeleton className="h-4" /></td>)}
                  </tr>
                ))
              : rows.map((r) => {
                  const cp = clickProps(r)
                  return (
                    <tr key={r.id} {...cp} className={cn('border-b border-line outline-none transition-colors last:border-0 hover:bg-canvas/70 focus-visible:bg-teal-50/40', cp.className, rowClassName?.(r.original))}>
                      {r.getVisibleCells().map((c) => {
                        const meta = c.column.columnDef.meta as { align?: 'right' | 'center'; className?: string } | undefined
                        return (
                          <td key={c.id} className={cn('px-4 align-middle', dense ? 'py-2' : 'py-3', meta?.align === 'right' && 'text-right tabular', meta?.className)}>
                            {flexRender(c.column.columnDef.cell, c.getContext())}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
          </tbody>
        </table>
        {!loading && rows.length === 0 && empty}
      </div>
      {total > pagination.pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span className="tabular">{from}–{to} di {total}</span>
          <div className="flex items-center gap-2">
            <label className="hidden items-center gap-1.5 sm:flex">
              Righe
              <select
                value={pagination.pageSize}
                onChange={(e) => setPagination({ pageIndex: 0, pageSize: Number(e.target.value) })}
                className="h-8 rounded-md border border-line bg-white px-1.5 text-[13px] text-ink"
              >
                {[10, 12, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <span className="tabular">Pag. {pagination.pageIndex + 1} / {Math.max(1, pageCount)}</span>
            <button type="button" aria-label="Pagina precedente" title="Pagina precedente" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} className="grid size-8 place-items-center rounded-md border border-line bg-white text-ink disabled:opacity-40 hover:bg-canvas">
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" aria-label="Pagina successiva" title="Pagina successiva" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} className="grid size-8 place-items-center rounded-md border border-line bg-white text-ink disabled:opacity-40 hover:bg-canvas">
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
