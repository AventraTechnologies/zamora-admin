import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Boxes, CalendarClock, CornerDownLeft, Receipt, Search, Stethoscope, UserCog, Users, Zap } from 'lucide-react'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useInvoiceViews, useVisibleAppointments, useVisiblePatients } from '@/hooks/data'
import { fullName } from '@/services/derived'
import { formatDateTime, formatEUR } from '@/utils/format'
import { appointmentStatus, invoiceStatus } from '@/lib/labels'
import { cn } from '@/utils/cn'
import { QUICK_ACTIONS } from './quickActions'

type Result = { id: string; group: string; icon: ReactNode; title: string; subtitle?: string; to: string }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Ricerca globale (Ctrl/⌘ + K): pazienti, appuntamenti, personale, trattamenti, magazzino, fatture. Rispetta i permessi. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const can = useCan()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const patients = useVisiblePatients()
  const appointments = useVisibleAppointments()
  const staff = useDB((s) => s.staff)
  const treatments = useDB((s) => s.treatments)
  const inventory = useDB((s) => s.inventory)
  const invoices = useInvoiceViews()
  const pMap = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients])

  useEffect(() => {
    if (open) { setQ(''); setActive(0); setTimeout(() => input.current?.focus(), 20) }
  }, [open])

  const results = useMemo<Result[]>(() => {
    const t = norm(q.trim())
    const out: Result[] = []
    if (!t) {
      return QUICK_ACTIONS.filter((a) => can(a.perm)).map((a) => ({ id: a.id, group: 'Azioni rapide', icon: <Zap />, title: a.label, to: a.to }))
    }
    const tokens = t.split(/\s+/)
    const match = (s: string) => { const n = norm(s); return tokens.every((k) => n.includes(k)) }
    if (can('patients.view')) {
      patients.filter((p) => match(`${p.firstName} ${p.lastName} ${p.code} ${p.phone} ${p.email}`)).slice(0, 6)
        .forEach((p) => out.push({ id: p.id, group: 'Pazienti', icon: <Users />, title: fullName(p), subtitle: `${p.code} · ${p.phone}`, to: `/patients/${p.id}` }))
    }
    if (can('appointments.view')) {
      appointments.filter((a) => { const p = pMap.get(a.patientId); return p && match(`${a.code} ${p.firstName} ${p.lastName}`) })
        .sort((a, b) => b.start.localeCompare(a.start)).slice(0, 5)
        .forEach((a) => out.push({ id: a.id, group: 'Appuntamenti', icon: <CalendarClock />, title: `${fullName(pMap.get(a.patientId))} — ${formatDateTime(a.start)}`, subtitle: `${a.code} · ${appointmentStatus[a.status].label}`, to: `/appointments?open=${a.id}` }))
    }
    if (can('staff.view')) {
      staff.filter((s) => match(`${s.firstName} ${s.lastName} ${s.position}`)).slice(0, 4)
        .forEach((s) => out.push({ id: s.id, group: 'Personale', icon: <UserCog />, title: fullName(s, true), subtitle: s.position, to: `/staff/${s.id}` }))
    }
    if (can('treatments.view')) {
      treatments.filter((t2) => match(`${t2.name} ${t2.code}`)).slice(0, 4)
        .forEach((t2) => out.push({ id: t2.id, group: 'Trattamenti', icon: <Stethoscope />, title: t2.name, subtitle: `${t2.code} · ${formatEUR(t2.price)}`, to: `/treatments?q=${encodeURIComponent(t2.name)}` }))
    }
    if (can('inventory.view')) {
      inventory.filter((i) => match(`${i.name} ${i.sku} ${i.code}`)).slice(0, 4)
        .forEach((i) => out.push({ id: i.id, group: 'Magazzino', icon: <Boxes />, title: i.name, subtitle: `${i.sku} · ${i.quantity} ${i.unit}`, to: `/inventory?open=${i.id}` }))
    }
    if (can('billing.view')) {
      invoices.filter((i) => i.number && match(`${i.number} ${fullName(pMap.get(i.patientId))}`)).slice(0, 5)
        .forEach((i) => out.push({ id: i.id, group: 'Fatture', icon: <Receipt />, title: `${i.number} — ${fullName(pMap.get(i.patientId))}`, subtitle: `${formatEUR(i.totals.total)} · ${invoiceStatus[i.effectiveStatus].label}`, to: `/billing/${i.id}` }))
    }
    return out
  }, [q, patients, appointments, staff, treatments, inventory, invoices, pMap, can])

  useEffect(() => setActive(0), [q])
  useEffect(() => {
    list.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const go = (r: Result) => { onClose(); navigate(r.to) }

  let lastGroup = ''
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-start justify-center p-4 pt-[10vh]" role="dialog" aria-modal="true" aria-label="Ricerca globale">
          <motion.div className="absolute inset-0 bg-[#0b1d29]/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.16 }}
            className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-white shadow-panel"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-[18px] text-muted" aria-hidden />
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cerca pazienti, appuntamenti, fatture, articoli…"
                aria-label="Cerca"
                className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-subtle"
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
                  else if (e.key === 'Enter' && results[active]) go(results[active])
                  else if (e.key === 'Escape') onClose()
                }}
              />
              <kbd className="rounded border border-line bg-canvas px-1.5 py-0.5 text-[10px] text-muted">ESC</kbd>
            </div>
            <ul ref={list} className="scroll-thin max-h-[55vh] overflow-y-auto p-2" role="listbox">
              {results.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted">Nessun risultato per “{q}”.</li>}
              {results.map((r, i) => {
                const header = r.group !== lastGroup ? r.group : null
                lastGroup = r.group
                return (
                  <li key={`${r.group}-${r.id}`} role="option" aria-selected={i === active}>
                    {header && <p className="px-2.5 pt-2.5 pb-1 text-[10.5px] font-semibold tracking-wider text-subtle uppercase">{header}</p>}
                    <button
                      type="button"
                      data-idx={i}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(r)}
                      className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left', i === active && 'bg-canvas')}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-white text-muted [&_svg]:size-4">{r.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{r.title}</span>
                        {r.subtitle && <span className="block truncate text-xs text-muted">{r.subtitle}</span>}
                      </span>
                      {i === active && <CornerDownLeft className="size-3.5 text-subtle" aria-hidden />}
                    </button>
                  </li>
                )
              })}
            </ul>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
