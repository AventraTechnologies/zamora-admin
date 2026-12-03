import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { cn } from '@/utils/cn'

export type MenuItem =
  | { type?: 'item'; label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean; disabled?: boolean; hint?: string }
  | { type: 'separator' }
  | { type: 'label'; label: string }

/** Menu a tendina accessibile (frecce, Esc, click esterno). Posizionato in un portale. */
export function Menu({ trigger, items, align = 'end', width = 220 }: { trigger: (p: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu'; ref: React.Ref<HTMLButtonElement> }) => ReactNode; items: MenuItem[]; align?: 'start' | 'end'; width?: number }) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; up: boolean }>({ top: 0, left: 0, up: false })

  useLayoutEffect(() => {
    if (!open || !btn.current) return
    const r = btn.current.getBoundingClientRect()
    const estH = items.length * 36 + 12
    const up = r.bottom + estH > window.innerHeight - 8 && r.top > estH
    let left = align === 'end' ? r.right - width : r.left
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8))
    setPos(up ? { bottom: window.innerHeight - r.top + 6, left, up } : { top: r.bottom + 6, left, up })
  }, [open, align, width, items.length])

  useEffect(() => {
    if (!open) return
    const first = menu.current?.querySelector<HTMLElement>('[role=menuitem]:not([disabled])')
    first?.focus()
    const onDown = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus() }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const els = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? [])
        const i = els.indexOf(document.activeElement as HTMLElement)
        els[(i + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length]?.focus()
      }
      if (e.key === 'Tab') setOpen(false)
    }
    const onScroll = () => setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open])

  return (
    <>
      {trigger({ onClick: () => setOpen((o) => !o), 'aria-expanded': open, 'aria-haspopup': 'menu', ref: btn })}
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={menu}
              role="menu"
              initial={{ opacity: 0, y: pos.up ? 4 : -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.12 }}
              style={{ top: pos.top, bottom: pos.bottom, left: pos.left, width }}
              className="fixed z-[70] rounded-xl border border-line bg-white p-1.5 shadow-pop"
            >
              {items.map((it, i) => {
                if (it.type === 'separator') return <div key={i} className="my-1 h-px bg-line" />
                if (it.type === 'label') return <p key={i} className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-subtle uppercase">{it.label}</p>
                return (
                  <button
                    key={i}
                    type="button"
                    role="menuitem"
                    disabled={it.disabled}
                    onClick={() => { setOpen(false); it.onSelect() }}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] outline-none disabled:cursor-not-allowed disabled:opacity-45',
                      it.danger ? 'text-danger hover:bg-danger-50 focus:bg-danger-50' : 'text-ink hover:bg-canvas focus:bg-canvas',
                    )}
                  >
                    {it.icon && <span className={cn('shrink-0 [&_svg]:size-4', it.danger ? 'text-danger' : 'text-muted')}>{it.icon}</span>}
                    <span className="flex-1 truncate">{it.label}</span>
                    {it.hint && <span className="text-[11px] text-subtle">{it.hint}</span>}
                  </button>
                )
              })}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
