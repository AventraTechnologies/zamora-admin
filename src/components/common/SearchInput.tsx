import { Search, X } from 'lucide-react'
import { cn } from '@/utils/cn'

export function SearchInput({ value, onChange, placeholder = 'Cerca…', className, label }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; label?: string }) {
  return (
    <div className={cn('relative min-w-[200px] flex-1 sm:max-w-xs', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        className="h-9 w-full rounded-lg border border-line bg-white pr-8 pl-9 text-sm placeholder:text-subtle focus:border-teal focus:ring-3 focus:ring-teal/15 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" aria-label="Cancella ricerca" onClick={() => onChange('')} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

export function FilterSelect({ value, onChange, options, label, className }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string; className?: string }) {
  return (
    <label className={cn('relative', className)}>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn('h-9 appearance-none rounded-lg border border-line bg-white pr-8 pl-3 text-[13px] text-ink hover:border-line-strong focus:border-teal focus:ring-3 focus:ring-teal/15 focus:outline-none', value && value !== 'all' && 'border-teal/50 bg-teal-50/40')}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <svg className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted" viewBox="0 0 16 16" fill="none" aria-hidden><path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </label>
  )
}
