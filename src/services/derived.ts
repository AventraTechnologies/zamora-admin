/**
 * Calcoli derivati puri (nessun effetto collaterale): totali fattura, stati, scorte, disponibilità.
 * Gli stessi calcoli andranno eseguiti lato server; qui servono a UI e servizi mock.
 */
import type {
  Appointment, Holiday, Invoice, InvoiceStatus, Leave, Patient, Payment, Settings, Staff, ToothCondition, ToothRecord, VatRate,
} from '@/types'
import type { StockStatus } from '@/lib/labels'
import { addMinutes, combine, diffDays, minutesToTime, parseDate, timeToMinutes, toISODate } from '@/utils/date'

export const round2 = (n: number) => Math.round(n * 100) / 100

export const fullName = (p?: { firstName: string; lastName: string; title?: string } | null, withTitle = false) =>
  p ? `${withTitle && p.title ? p.title + ' ' : ''}${p.firstName} ${p.lastName}` : '—'

/* ───────────── Fatture ───────────── */

export type InvoiceTotals = { gross: number; discount: number; taxable: number; vat: number; stamp: number; total: number; byRate: { rate: VatRate; taxable: number; vat: number }[] }

export function invoiceTotals(inv: Pick<Invoice, 'lines' | 'stampDuty'>, vatRates: VatRate[]): InvoiceTotals {
  let gross = 0, discount = 0
  const byRate = new Map<string, { rate: VatRate; taxable: number; vat: number }>()
  for (const l of inv.lines) {
    const g = l.qty * l.unitPrice
    const d = g * (l.discountPct / 100)
    gross += g
    discount += d
    const rate = vatRates.find((r) => r.id === l.vatRateId) ?? { id: l.vatRateId, label: '—', rate: 0 }
    const row = byRate.get(rate.id) ?? { rate, taxable: 0, vat: 0 }
    row.taxable += g - d
    row.vat += (g - d) * (rate.rate / 100)
    byRate.set(rate.id, row)
  }
  const rows = [...byRate.values()].map((r) => ({ ...r, taxable: round2(r.taxable), vat: round2(r.vat) }))
  const taxable = round2(gross - discount)
  const vat = round2(rows.reduce((s, r) => s + r.vat, 0))
  const stamp = inv.stampDuty || 0
  return { gross: round2(gross), discount: round2(discount), taxable, vat, stamp, total: round2(taxable + vat + stamp), byRate: rows }
}

/** Bollo: dovuto sulle fatture con importi esenti da IVA oltre la soglia (configurabile) */
export function computeStampDuty(inv: Pick<Invoice, 'lines'>, settings: Settings) {
  if (!settings.invoice.stampDutyEnabled) return 0
  const exemptIds = new Set(settings.tax.vatRates.filter((r) => r.rate === 0).map((r) => r.id))
  const exempt = inv.lines.filter((l) => exemptIds.has(l.vatRateId)).reduce((s, l) => s + l.qty * l.unitPrice * (1 - l.discountPct / 100), 0)
  return exempt > settings.invoice.stampDutyThreshold ? settings.invoice.stampDutyAmount : 0
}

export function paidIndex(payments: Payment[]) {
  const m = new Map<string, number>()
  for (const p of payments) m.set(p.invoiceId, round2((m.get(p.invoiceId) || 0) + p.amount))
  return m
}

export function invoiceStatus(inv: Invoice, total: number, paid: number, todayISO: string): InvoiceStatus {
  if (inv.status === 'draft' || inv.status === 'cancelled') return inv.status
  if (paid >= total - 0.004) return 'paid'
  if (inv.dueDate < todayISO) return 'overdue'
  if (paid > 0) return 'partially_paid'
  return 'issued'
}

export type InvoiceView = Invoice & { totals: InvoiceTotals; paid: number; balance: number; effectiveStatus: InvoiceStatus }

export function invoiceViews(invoices: Invoice[], payments: Payment[], vatRates: VatRate[], todayISO: string): InvoiceView[] {
  const paid = paidIndex(payments)
  return invoices.map((inv) => {
    const totals = invoiceTotals(inv, vatRates)
    const p = paid.get(inv.id) || 0
    const st = invoiceStatus(inv, totals.total, p, todayISO)
    return { ...inv, totals, paid: p, balance: st === 'cancelled' || st === 'draft' ? 0 : round2(totals.total - p), effectiveStatus: st }
  })
}

/* ───────────── Magazzino ───────────── */

export function stockStatusOf(qty: number, min: number, expiry: string | undefined, warnDays: number, todayISO: string): StockStatus {
  if (expiry && expiry < todayISO) return 'expired'
  if (qty <= 0) return 'out'
  if (expiry && diffDays(expiry, todayISO) <= warnDays) return 'expiring'
  if (qty <= min) return 'low'
  return 'ok'
}

/** Tutti gli avvisi applicabili (un articolo può essere sia in scadenza sia sotto scorta) */
export function stockFlags(qty: number, min: number, expiry: string | undefined, warnDays: number, todayISO: string) {
  const flags: StockStatus[] = []
  if (expiry && expiry < todayISO) flags.push('expired')
  else if (expiry && diffDays(expiry, todayISO) <= warnDays) flags.push('expiring')
  if (qty <= 0) flags.push('out')
  else if (qty <= min) flags.push('low')
  return flags
}

/* ───────────── Agenda ───────────── */

export const BLOCKING: Appointment['status'][] = ['scheduled', 'confirmed', 'checked_in', 'in_progress', 'completed']

export function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return new Date(aStart) < new Date(bEnd) && new Date(bStart) < new Date(aEnd)
}

export type Conflict = { kind: 'dentist' | 'room' | 'patient'; appointment: Appointment }

export function findConflicts(all: Appointment[], c: Pick<Appointment, 'start' | 'end' | 'dentistId' | 'roomId' | 'patientId'> & { id?: string }): Conflict[] {
  const out: Conflict[] = []
  for (const a of all) {
    if (a.id === c.id || !BLOCKING.includes(a.status)) continue
    if (!overlaps(a.start, a.end, c.start, c.end)) continue
    if (a.dentistId === c.dentistId) out.push({ kind: 'dentist', appointment: a })
    else if (a.roomId === c.roomId) out.push({ kind: 'room', appointment: a })
    else if (a.patientId === c.patientId) out.push({ kind: 'patient', appointment: a })
  }
  return out
}

export function isOnLeave(staffId: string, dateISO: string, leaves: Leave[]) {
  return leaves.some((l) => l.staffId === staffId && l.status === 'approved' && l.from <= dateISO && l.to >= dateISO)
}

export type Availability = { working: boolean; reason?: string; shifts: { start: string; end: string }[] }

export function dentistAvailability(staff: Staff, dateISO: string, leaves: Leave[], holidays: Holiday[]): Availability {
  const hol = holidays.find((h) => h.date === dateISO)
  if (hol) return { working: false, reason: hol.name, shifts: [] }
  if (isOnLeave(staff.id, dateISO, leaves)) return { working: false, reason: 'In assenza', shifts: [] }
  const shifts = staff.schedule[parseDate(dateISO).getDay()] || []
  if (!shifts.length) return { working: false, reason: 'Non in turno', shifts: [] }
  return { working: true, shifts }
}

/** Orari di inizio liberi per un medico (e sala, se indicata) in un giorno */
export function availableSlots(opts: {
  staff: Staff; dateISO: string; duration: number; step: number; appointments: Appointment[]; leaves: Leave[]; holidays: Holiday[];
  roomId?: string; excludeId?: string; patientId?: string
}): string[] {
  const av = dentistAvailability(opts.staff, opts.dateISO, opts.leaves, opts.holidays)
  if (!av.working) return []
  const dayAppts = opts.appointments.filter((a) => a.id !== opts.excludeId && BLOCKING.includes(a.status) && a.start.startsWith(opts.dateISO.slice(0, 7)) && toISODate(new Date(a.start)) === opts.dateISO)
  const slots: string[] = []
  const now = Date.now()
  for (const sh of av.shifts) {
    for (let m = timeToMinutes(sh.start); m + opts.duration <= timeToMinutes(sh.end); m += opts.step) {
      const start = combine(opts.dateISO, minutesToTime(m))
      if (new Date(start).getTime() < now) continue
      const end = addMinutes(new Date(start), opts.duration).toISOString()
      const busy = dayAppts.some((a) => overlaps(a.start, a.end, start, end) && (a.dentistId === opts.staff.id || (opts.roomId && a.roomId === opts.roomId) || (opts.patientId && a.patientId === opts.patientId)))
      if (!busy) slots.push(minutesToTime(m))
    }
  }
  return slots
}

/* ───────────── Pazienti ───────────── */

/** Visibilità: chi non ha patients.viewAll vede solo i pazienti assegnati o con appuntamenti con sé */
export function visiblePatientIds(patients: Patient[], appointments: Appointment[], staffId: string, viewAll: boolean): Set<string> | null {
  if (viewAll) return null
  const ids = new Set<string>()
  for (const p of patients) if (p.assignedDentistId === staffId) ids.add(p.id)
  for (const a of appointments) if (a.dentistId === staffId) ids.add(a.patientId)
  return ids
}

export function currentTeeth(records: ToothRecord[]): Map<number, ToothRecord> {
  const m = new Map<number, ToothRecord>()
  for (const r of records) {
    const prev = m.get(r.tooth)
    if (!prev || prev.recordedAt <= r.recordedAt) m.set(r.tooth, r)
  }
  return m
}

export function conditionOf(map: Map<number, ToothRecord>, tooth: number): ToothCondition {
  return map.get(tooth)?.condition ?? 'healthy'
}
