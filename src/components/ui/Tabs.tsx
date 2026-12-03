import { useRef, type ReactNode, type KeyboardEvent } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/utils/cn'

export type TabDef<T extends string> = { id: T; label: string; icon?: ReactNode; count?: number; hidden?: boolean }

export function Tabs<T extends string>({ tabs, value, onChange, className, layoutId = 'tabs' }: { tabs: TabDef<T>[]; value: T; onChange: (v: T) => void; className?: string; layoutId?: string }) {
  const visible = tabs.filter((t) => !t.hidden)
  const ref = useRef<HTMLDivElement>(null)
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const i = visible.findIndex((t) => t.id === value)
    const next = visible[(i + (e.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length]
    onChange(next.id)
    ref.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus()
  }
  return (
    <div ref={ref} role="tablist" onKeyDown={onKey} className={cn('scroll-thin -mb-px flex gap-1 overflow-x-auto border-b border-line', className)}>
      {visible.map((t) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            data-tab={t.id}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cn('relative flex shrink-0 items-center gap-1.5 px-3 pt-2 pb-2.5 text-[13px] font-medium whitespace-nowrap transition-colors', active ? 'text-ink' : 'text-muted hover:text-ink')}
          >
            {t.icon && <span className="[&_svg]:size-4">{t.icon}</span>}
            {t.label}
            {t.count != null && <span className={cn('rounded-full px-1.5 text-[11px] tabular', active ? 'bg-primary text-white' : 'bg-slate-100 text-muted')}>{t.count}</span>}
            {active && <motion.span layoutId={layoutId} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-teal" transition={{ duration: 0.2 }} />}
          </button>
        )
      })}
    </div>
  )
}

/** Controllo segmentato (viste, intervalli) */
export function Segmented<T extends string>({ options, value, onChange, size = 'md', className }: { options: { value: T; label: string; icon?: ReactNode }[]; value: T; onChange: (v: T) => void; size?: 'sm' | 'md'; className?: string }) {
  return (
    <div className={cn('inline-flex rounded-lg border border-line bg-canvas p-0.5', className)} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors',
            size === 'sm' ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-[13px]',
            o.value === value ? 'bg-white text-ink shadow-card ring-1 ring-line' : 'text-muted hover:text-ink',
          )}
        >
          {o.icon && <span className="[&_svg]:size-3.5">{o.icon}</span>}
          {o.label}
        </button>
      ))}
    </div>
  )
}
