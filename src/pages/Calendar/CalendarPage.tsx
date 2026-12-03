import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { Appointment } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useDentists, usePatientMap, useStaffMap, useTreatmentMap, useVisibleAppointments } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { FilterSelect } from '@/components/common/SearchInput'
import { Card } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Segmented } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { useAppointmentPanels } from '@/components/appointments/useAppointmentPanels'
import { appointmentStatus } from '@/lib/labels'
import { dentistAvailability, fullName } from '@/services/derived'
import { myStaffId, rescheduleAppointment } from '@/services/clinic'
import { addDays, addMonths, minutesOfDay, minutesToTime, MONTHS_LONG, startOfMonth, startOfWeek, timeToMinutes, toISODate, WEEKDAYS_LONG, WEEKDAYS_SHORT } from '@/utils/date'
import { formatTime } from '@/utils/format'
import { cn } from '@/utils/cn'

type View = 'day' | 'week' | 'month' | 'dentist' | 'room'
const HOUR_PX = 64
const VIEWS: { value: View; label: string }[] = [
  { value: 'day', label: 'Giorno' },
  { value: 'week', label: 'Settimana' },
  { value: 'month', label: 'Mese' },
  { value: 'dentist', label: 'Medici' },
  { value: 'room', label: 'Sale' },
]

type Column = { key: string; date: string; label: string; sub?: string; color?: string; dentistId?: string; roomId?: string; closed?: string; shifts?: { start: string; end: string }[] }

function tint(hex: string | undefined, alpha: string) {
  return hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex + alpha : undefined
}

/** Disposizione in corsie degli appuntamenti sovrapposti */
function layout(items: Appointment[]) {
  const sorted = [...items].sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end))
  const out: { a: Appointment; lane: number; lanes: number }[] = []
  let cluster: { a: Appointment; lane: number }[] = []
  let clusterEnd = ''
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1))
    cluster.forEach((c) => out.push({ ...c, lanes }))
    cluster = []
  }
  for (const a of sorted) {
    if (cluster.length && a.start >= clusterEnd) flush()
    const used = new Set(cluster.filter((c) => c.a.end > a.start).map((c) => c.lane))
    let lane = 0
    while (used.has(lane)) lane++
    cluster.push({ a, lane })
    clusterEnd = cluster.length === 1 || a.end > clusterEnd ? a.end : clusterEnd
  }
  if (cluster.length) flush()
  return out
}

export default function CalendarPage() {
  const can = useCan()
  const toast = useToast()
  const appts = useVisibleAppointments()
  const dentists = useDentists()
  const rooms = useDB((s) => s.rooms).filter((r) => r.active)
  const leaves = useDB((s) => s.leaves)
  const holidays = useDB((s) => s.holidays)
  const cfg = useDB((s) => s.settings.appointments)
  const pMap = usePatientMap()
  const sMap = useStaffMap()
  const tMap = useTreatmentMap()
  const { openDetail, openNew, panels } = useAppointmentPanels()
  const me = myStaffId()
  const iAmDentist = dentists.some((d) => d.id === me)
  const [view, setView] = useState<View>(() => (window.innerWidth < 768 ? 'day' : iAmDentist ? 'week' : 'dentist'))
  const [cursor, setCursor] = useState(() => new Date())
  const [dentistFilter, setDentistFilter] = useState(() => (iAmDentist && me ? me : 'all'))
  const [dragId, setDragId] = useState<string | null>(null)

  const dayStartMin = timeToMinutes(cfg.dayStart)
  const dayEndMin = timeToMinutes(cfg.dayEnd)
  const hours = useMemo(() => { const h: number[] = []; for (let m = Math.floor(dayStartMin / 60) * 60; m < dayEndMin; m += 60) h.push(m); return h }, [dayStartMin, dayEndMin])
  const gridStart = hours[0]
  const gridHeight = (dayEndMin - gridStart) / 60 * HOUR_PX

  const shown = useMemo(() => appts.filter((a) => a.status !== 'cancelled' && (dentistFilter === 'all' || a.dentistId === dentistFilter)), [appts, dentistFilter])
  const byDay = useMemo(() => {
    const m = new Map<string, Appointment[]>()
    for (const a of shown) { const k = toISODate(new Date(a.start)); const arr = m.get(k); if (arr) arr.push(a); else m.set(k, [a]) }
    return m
  }, [shown])

  const todayISO = toISODate(new Date())
  const dayISO = toISODate(cursor)
  const holidayOf = (iso: string) => holidays.find((h) => h.date === iso)?.name

  const columns: Column[] = useMemo(() => {
    if (view === 'week') {
      const s = startOfWeek(cursor)
      const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(s, i)).filter((d) => cfg.workingDays.includes(d.getDay()) || (byDay.get(toISODate(d))?.length ?? 0) > 0)
      return days.map((d) => {
        const iso = toISODate(d)
        const dent = dentistFilter !== 'all' ? sMap.get(dentistFilter) : undefined
        const av = dent ? dentistAvailability(dent, iso, leaves, holidays) : undefined
        return { key: iso, date: iso, label: `${WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()}`, dentistId: dent?.id, closed: holidayOf(iso) ?? (av && !av.working ? av.reason : undefined), shifts: av?.shifts }
      })
    }
    if (view === 'dentist') {
      const list = dentistFilter === 'all' ? dentists : dentists.filter((d) => d.id === dentistFilter)
      return list.map((d) => {
        const av = dentistAvailability(d, dayISO, leaves, holidays)
        return { key: d.id, date: dayISO, label: fullName(d, true), sub: d.specialization ?? d.position, color: d.color, dentistId: d.id, closed: av.working ? undefined : av.reason, shifts: av.shifts }
      })
    }
    if (view === 'room') return rooms.map((r) => ({ key: r.id, date: dayISO, label: r.name, color: r.color, roomId: r.id, closed: holidayOf(dayISO) }))
    const dent = dentistFilter !== 'all' ? sMap.get(dentistFilter) : undefined
    const av = dent ? dentistAvailability(dent, dayISO, leaves, holidays) : undefined
    return [{ key: dayISO, date: dayISO, label: `${WEEKDAYS_LONG[cursor.getDay()]} ${cursor.getDate()} ${MONTHS_LONG[cursor.getMonth()]}`, dentistId: dent?.id, closed: holidayOf(dayISO) ?? (av && !av.working ? av.reason : undefined), shifts: av?.shifts }]
  }, [view, cursor, dayISO, dentists, rooms, dentistFilter, leaves, holidays, cfg.workingDays, byDay, sMap]) // eslint-disable-line react-hooks/exhaustive-deps

  const itemsFor = (c: Column) => (byDay.get(c.date) ?? []).filter((a) => (view === 'dentist' ? a.dentistId === c.dentistId : view === 'room' ? a.roomId === c.roomId : true))

  const move = (dir: -1 | 1) => setCursor((c) => (view === 'month' ? addMonths(c, dir) : view === 'week' ? addDays(c, 7 * dir) : addDays(c, dir)))
  const title = useMemo(() => {
    if (view === 'month') return `${MONTHS_LONG[cursor.getMonth()]} ${cursor.getFullYear()}`
    if (view === 'week') {
      const s = startOfWeek(cursor); const e = addDays(s, 6)
      return s.getMonth() === e.getMonth() ? `${s.getDate()}–${e.getDate()} ${MONTHS_LONG[s.getMonth()]} ${s.getFullYear()}` : `${s.getDate()} ${MONTHS_LONG[s.getMonth()].slice(0, 3)} – ${e.getDate()} ${MONTHS_LONG[e.getMonth()].slice(0, 3)} ${e.getFullYear()}`
    }
    return `${WEEKDAYS_LONG[cursor.getDay()]} ${cursor.getDate()} ${MONTHS_LONG[cursor.getMonth()]} ${cursor.getFullYear()}`
  }, [view, cursor])

  const canManage = can('appointments.manage')
  const minutesFromY = (y: number) => {
    const raw = gridStart + (y / HOUR_PX) * 60
    return Math.max(dayStartMin, Math.min(dayEndMin - cfg.slotMinutes, Math.floor(raw / cfg.slotMinutes) * cfg.slotMinutes))
  }

  const onDrop = async (e: React.DragEvent, c: Column) => {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/appointment') || dragId
    setDragId(null)
    if (!id) return
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const offset = Number(e.dataTransfer.getData('text/offset') || 0)
    const min = minutesFromY(e.clientY - rect.top - offset)
    const [y, mo, d] = c.date.split('-').map(Number)
    const start = new Date(y, mo - 1, d, Math.floor(min / 60), min % 60)
    const a = appts.find((x) => x.id === id)
    if (!a || new Date(a.start).getTime() === start.getTime() && (!c.dentistId || c.dentistId === a.dentistId) && (!c.roomId || c.roomId === a.roomId)) return
    try {
      await rescheduleAppointment(id, start, view === 'dentist' ? c.dentistId : undefined, view === 'room' ? c.roomId : undefined)
      toast.success('Appuntamento spostato', `${fullName(pMap.get(a.patientId))} · ${c.date.split('-').reverse().join('/')} alle ${minutesToTime(min)}`)
    } catch (err) { toast.fromError(err, 'Impossibile spostare l’appuntamento') }
  }

  // Scorrimento automatico verso l'orario corrente
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (view === 'month' || !scroller.current) return
    const now = minutesOfDay(new Date())
    scroller.current.scrollTop = Math.max(0, ((Math.min(Math.max(now, dayStartMin), dayEndMin) - gridStart) / 60) * HOUR_PX - 120)
  }, [view]) // eslint-disable-line react-hooks/exhaustive-deps

  const nowMin = minutesOfDay(new Date())
  const colMin = view === 'week' ? 120 : view === 'day' ? 240 : 170

  return (
    <div>
      <PageHeader
        title="Agenda"
        description="Trascina un appuntamento per spostarlo · clicca su uno spazio libero per prenotare"
        actions={canManage && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openNew({ date: view === 'month' ? undefined : dayISO, dentistId: dentistFilter !== 'all' ? dentistFilter : undefined })}>Nuovo appuntamento</Button>}
      />
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-1">
            <IconButton label="Precedente" variant="secondary" size="sm" onClick={() => move(-1)}><ChevronLeft className="size-4" /></IconButton>
            <IconButton label="Successivo" variant="secondary" size="sm" onClick={() => move(1)}><ChevronRight className="size-4" /></IconButton>
            <Button size="sm" onClick={() => setCursor(new Date())}>Oggi</Button>
          </div>
          <h2 className="min-w-0 flex-1 truncate font-display text-[15px] font-semibold first-letter:uppercase">{title}</h2>
          <FilterSelect label="Medico" value={dentistFilter} onChange={setDentistFilter} options={[{ value: 'all', label: 'Tutti i medici' }, ...dentists.map((d) => ({ value: d.id, label: fullName(d, true) }))]} />
          <Segmented value={view} onChange={setView} options={VIEWS} />
        </div>

        {view === 'month' ? (
          <MonthGrid cursor={cursor} byDay={byDay} todayISO={todayISO} holidays={holidays} sMap={sMap} pMap={pMap} workingDays={cfg.workingDays}
            onPickDay={(d) => { setCursor(d); setView('day') }} onOpen={openDetail} />
        ) : (
          <div ref={scroller} className="scroll-thin max-h-[calc(100vh-260px)] min-h-[420px] overflow-auto">
            <div style={{ minWidth: 56 + columns.length * colMin }}>
              {/* Intestazioni colonne */}
              <div className="sticky top-0 z-20 flex border-b border-line bg-white">
                <div className="w-14 shrink-0" />
                {columns.map((c) => (
                  <div key={c.key} className={cn('min-w-0 flex-1 border-l border-line px-2 py-2', c.date === todayISO && view === 'week' && 'bg-teal-50/50')}>
                    <p className={cn('flex items-center gap-1.5 truncate text-[13px] font-semibold', c.date === todayISO && view === 'week' && 'text-teal-700')}>
                      {c.color && <span className="size-2 shrink-0 rounded-full" style={{ background: c.color }} />}{c.label}
                    </p>
                    <p className="truncate text-[11px] text-muted">{c.closed ?? c.sub ?? `${itemsFor(c).length} appuntamenti`}</p>
                  </div>
                ))}
              </div>
              <div className="relative flex" style={{ height: gridHeight }}>
                {/* Ore */}
                <div className="relative w-14 shrink-0">
                  {hours.map((m) => <span key={m} className="absolute right-2 -translate-y-1/2 text-[11px] text-subtle tabular" style={{ top: ((m - gridStart) / 60) * HOUR_PX }}>{m === gridStart ? '' : minutesToTime(m)}</span>)}
                </div>
                {columns.map((c) => {
                  const items = layout(itemsFor(c))
                  return (
                    <div
                      key={c.key}
                      className={cn('relative min-w-0 flex-1 border-l border-line', c.closed && 'bg-[repeating-linear-gradient(135deg,#f5f7fa_0_6px,#fff_6px_12px)]', dragId && 'bg-teal-50/30')}
                      onDragOver={(e) => { if (canManage) { e.preventDefault(); e.dataTransfer.dropEffect = 'move' } }}
                      onDrop={(e) => onDrop(e, c)}
                      onClick={(e) => {
                        if (!canManage || e.target !== e.currentTarget) return
                        const rect = e.currentTarget.getBoundingClientRect()
                        const min = minutesFromY(e.clientY - rect.top)
                        openNew({ date: c.date, startTime: minutesToTime(min), dentistId: c.dentistId ?? (dentistFilter !== 'all' ? dentistFilter : undefined), roomId: c.roomId })
                      }}
                    >
                      {hours.map((m) => <div key={m} className="pointer-events-none absolute inset-x-0 border-t border-line/70" style={{ top: ((m - gridStart) / 60) * HOUR_PX }} />)}
                      {hours.map((m) => <div key={'h' + m} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line/40" style={{ top: ((m + 30 - gridStart) / 60) * HOUR_PX }} />)}
                      {/* Fuori turno */}
                      {c.shifts && c.shifts.length > 0 && (() => {
                        const blocks: [number, number][] = []
                        let prev = gridStart
                        for (const s of [...c.shifts].sort((x, y) => x.start.localeCompare(y.start))) { const st = timeToMinutes(s.start); if (st > prev) blocks.push([prev, st]); prev = Math.max(prev, timeToMinutes(s.end)) }
                        if (prev < dayEndMin) blocks.push([prev, dayEndMin])
                        return blocks.map(([a, b]) => <div key={a} className="pointer-events-none absolute inset-x-0 bg-canvas/80" style={{ top: ((a - gridStart) / 60) * HOUR_PX, height: ((b - a) / 60) * HOUR_PX }} />)
                      })()}
                      {c.date === todayISO && nowMin >= gridStart && nowMin <= dayEndMin && (
                        <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-danger" style={{ top: ((nowMin - gridStart) / 60) * HOUR_PX }}><span className="absolute -top-[5px] -left-1 size-2 rounded-full bg-danger" /></div>
                      )}
                      {items.map(({ a, lane, lanes }) => {
                        const s = minutesOfDay(new Date(a.start))
                        const e = minutesOfDay(new Date(a.end))
                        const top = ((Math.max(s, gridStart) - gridStart) / 60) * HOUR_PX
                        const h = Math.max(20, ((e - Math.max(s, gridStart)) / 60) * HOUR_PX - 2)
                        const color = sMap.get(a.dentistId)?.color
                        const draggable = canManage && ['scheduled', 'confirmed'].includes(a.status)
                        const p = pMap.get(a.patientId)
                        const faded = a.status === 'no_show' || a.status === 'completed'
                        return (
                          <button
                            key={a.id}
                            type="button"
                            draggable={draggable}
                            onDragStart={(ev) => { ev.dataTransfer.setData('text/appointment', a.id); ev.dataTransfer.setData('text/offset', String(ev.clientY - ev.currentTarget.getBoundingClientRect().top)); ev.dataTransfer.effectAllowed = 'move'; setDragId(a.id) }}
                            onDragEnd={() => setDragId(null)}
                            onClick={() => openDetail(a.id)}
                            title={`${formatTime(a.start)}–${formatTime(a.end)} · ${fullName(p)} · ${tMap.get(a.treatmentId ?? '')?.name ?? ''} · ${appointmentStatus[a.status].label}`}
                            className={cn('absolute z-[5] overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-left text-[11.5px] leading-tight shadow-xs transition-shadow hover:z-10 hover:shadow-md focus-visible:z-10',
                              draggable && 'cursor-grab active:cursor-grabbing', faded && 'opacity-60', dragId === a.id && 'opacity-40', a.status === 'no_show' && 'line-through')}
                            style={{ top, height: h, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)`, background: tint(color, '1f') ?? '#eef2f6', borderLeftColor: color }}
                          >
                            <p className="truncate font-semibold text-ink">{p ? `${p.lastName} ${p.firstName}` : '—'}</p>
                            {h > 30 && <p className="truncate text-muted tabular">{formatTime(a.start)}–{formatTime(a.end)}</p>}
                            {h > 46 && <p className="truncate text-muted">{tMap.get(a.treatmentId ?? '')?.name}</p>}
                            {h > 62 && <span className="mt-0.5 inline-block rounded bg-white/70 px-1 text-[10px] font-medium text-ink">{appointmentStatus[a.status].label}</span>}
                          </button>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line px-4 py-2.5">
          {dentists.map((d) => <span key={d.id} className="flex items-center gap-1.5 text-[11.5px] text-muted"><span className="size-2 rounded-full" style={{ background: d.color }} />{fullName(d, true)}</span>)}
          <span className="ml-auto flex items-center gap-1.5 text-[11.5px] text-muted"><span className="size-3 rounded-sm border border-line bg-canvas" />Fuori turno / chiuso</span>
        </div>
      </Card>
      {panels}
    </div>
  )
}

function MonthGrid({ cursor, byDay, todayISO, holidays, sMap, pMap, workingDays, onPickDay, onOpen }: {
  cursor: Date; byDay: Map<string, Appointment[]>; todayISO: string; holidays: { date: string; name: string }[]
  sMap: Map<string, { color: string }>; pMap: Map<string, { firstName: string; lastName: string }>; workingDays: number[]
  onPickDay: (d: Date) => void; onOpen: (id: string) => void
}) {
  const first = startOfWeek(startOfMonth(cursor))
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i))
  const weeks = days[35].getMonth() !== cursor.getMonth() ? days.slice(0, 35) : days
  return (
    <div className="scroll-thin overflow-x-auto">
      <div className="min-w-[720px]">
        <div className="grid grid-cols-7 border-b border-line bg-canvas/60">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="px-2 py-2 text-[11.5px] font-semibold tracking-wide text-muted uppercase">{WEEKDAYS_SHORT[d]}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {weeks.map((d) => {
            const iso = toISODate(d)
            const list = (byDay.get(iso) ?? []).sort((a, b) => a.start.localeCompare(b.start))
            const inMonth = d.getMonth() === cursor.getMonth()
            const hol = holidays.find((h) => h.date === iso)
            const closed = !!hol || !workingDays.includes(d.getDay())
            return (
              <div key={iso} className={cn('min-h-[112px] border-r border-b border-line p-1.5 [&:nth-child(7n)]:border-r-0', !inMonth && 'bg-canvas/50', closed && inMonth && 'bg-[repeating-linear-gradient(135deg,#f8fafc_0_6px,#fff_6px_12px)]')}>
                <button type="button" onClick={() => onPickDay(d)} className={cn('mb-1 flex w-full items-center justify-between rounded px-1 text-left text-xs hover:bg-canvas', !inMonth && 'text-subtle')}>
                  <span className={cn('grid size-6 place-items-center rounded-full font-semibold tabular', iso === todayISO && 'bg-teal text-white')}>{d.getDate()}</span>
                  {list.length > 0 && <span className="text-[11px] text-muted">{list.length}</span>}
                </button>
                {hol && <p className="truncate px-1 text-[10.5px] font-medium text-warning-700">{hol.name}</p>}
                <ul className="space-y-0.5">
                  {list.slice(0, 3).map((a) => {
                    const p = pMap.get(a.patientId)
                    return (
                      <li key={a.id}>
                        <button type="button" onClick={() => onOpen(a.id)} className="flex w-full items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[11px] hover:bg-canvas">
                          <span className="size-1.5 shrink-0 rounded-full" style={{ background: sMap.get(a.dentistId)?.color }} />
                          <span className="text-muted tabular">{formatTime(a.start)}</span>
                          <span className="truncate">{p?.lastName}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {list.length > 3 && <button type="button" onClick={() => onPickDay(d)} className="mt-0.5 px-1 text-[11px] font-medium text-teal-700 hover:underline">+{list.length - 3} altri</button>}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
