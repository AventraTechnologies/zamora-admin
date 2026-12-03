import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronsUpDown, Search } from 'lucide-react'
import { cn } from '@/utils/cn'
import { controlBase } from './Form'

export type ComboOption = { value: string; label: string; description?: string; leading?: ReactNode; keywords?: string }

/** Selezione con ricerca (pazienti, articoli…). Tastiera: ↑ ↓ Invio Esc. */
export function Combobox({ options, value, onChange, placeholder = 'Seleziona…', id, invalid, disabled, emptyText = 'Nessun risultato', limit = 50 }: {
  options: ComboOption[]; value: string; onChange: (v: string) => void; placeholder?: string; id?: string; invalid?: boolean; disabled?: boolean; emptyText?: string; limit?: number
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()
  const selected = options.find((o) => o.value === value)

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase()
    const res = t ? options.filter((o) => `${o.label} ${o.description ?? ''} ${o.keywords ?? ''}`.toLowerCase().includes(t)) : options
    return res.slice(0, limit)
  }, [q, options, limit])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])
  useEffect(() => setActive(0), [q])

  const choose = (v: string) => { onChange(v); setOpen(false); setQ('') }

  return (
    <div ref={wrap} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => { setOpen((o) => !o); setTimeout(() => input.current?.focus(), 10) }}
        className={cn(controlBase, 'flex h-9 items-center gap-2 px-3 text-left')}
      >
        {selected?.leading}
        <span className={cn('flex-1 truncate', !selected && 'text-subtle')}>{selected ? selected.label : placeholder}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden />
      </button>
      {open && (
        <div className="absolute z-30 mt-1.5 w-full min-w-[16rem] overflow-hidden rounded-xl border border-line bg-white shadow-pop">
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Search className="size-4 text-muted" aria-hidden />
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              role="combobox"
              aria-controls={listId}
              aria-expanded
              aria-label="Cerca"
              placeholder="Cerca…"
              className="h-10 flex-1 bg-transparent text-sm outline-none"
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, filtered.length - 1)) }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
                else if (e.key === 'Enter') { e.preventDefault(); if (filtered[active]) choose(filtered[active].value) }
                else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) }
              }}
            />
          </div>
          <ul id={listId} role="listbox" className="scroll-thin max-h-64 overflow-y-auto p-1">
            {filtered.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">{emptyText}</li>}
            {filtered.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => { e.preventDefault(); choose(o.value) }}
                className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm', i === active && 'bg-canvas')}
              >
                {o.leading}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-ink">{o.label}</p>
                  {o.description && <p className="truncate text-xs text-muted">{o.description}</p>}
                </div>
                {o.value === value && <Check className="size-4 text-teal" aria-hidden />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
