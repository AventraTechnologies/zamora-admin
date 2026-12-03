/**
 * Aggregazioni per dashboard, statistiche e report. Tutti i valori derivano dai dati applicativi.
 */
import type { Appointment, Expense, Patient, Payment, Treatment, TreatmentCategory } from '@/types'
import type { InvoiceView } from './derived'
import { addDays, addMonths, MONTHS_SHORT, parseDate, startOfMonth, startOfWeek, toISODate, pad2 } from '@/utils/date'

export type Granularity = 'day' | 'week' | 'month' | 'year'

export type Bucket = { key: string; label: string; from: string; to: string }

/** Genera i periodi (giorni/settimane/mesi/anni) che coprono l'intervallo */
export function buckets(g: Granularity, from: string, to: string): Bucket[] {
  const out: Bucket[] = []
  const end = parseDate(to)
  if (g === 'day') {
    for (let d = parseDate(from); d <= end; d = addDays(d, 1)) {
      const k = toISODate(d)
      out.push({ key: k, label: `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`, from: k, to: k })
    }
  } else if (g === 'week') {
    for (let d = startOfWeek(parseDate(from)); d <= end; d = addDays(d, 7)) {
      out.push({ key: toISODate(d), label: `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`, from: toISODate(d), to: toISODate(addDays(d, 6)) })
    }
  } else if (g === 'month') {
    for (let d = startOfMonth(parseDate(from)); d <= end; d = addMonths(d, 1)) {
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0)
      out.push({ key: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`, label: `${MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, from: toISODate(d), to: toISODate(last) })
    }
  } else {
    for (let y = parseDate(from).getFullYear(); y <= end.getFullYear(); y++) out.push({ key: String(y), label: String(y), from: `${y}-01-01`, to: `${y}-12-31` })
  }
  // I periodi ai bordi vengono ritagliati sull'intervallo richiesto
  return out.map((b) => ({ ...b, from: b.from < from ? from : b.from, to: b.to > to ? to : b.to }))
}

/** Associa una data (YYYY-MM-DD o ISO) al suo periodo */
function bucketIndex(bs: Bucket[]) {
  return (iso: string) => {
    const d = iso.slice(0, 10)
    // ricerca binaria sui periodi ordinati
    let lo = 0, hi = bs.length - 1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (d < bs[mid].from) hi = mid - 1
      else if (d > bs[mid].to) lo = mid + 1
      else return mid
    }
    return -1
  }
}

const localDay = (iso: string) => (iso.length <= 10 ? iso : toISODate(new Date(iso)))

export const inRange = (iso: string, from: string, to: string) => {
  const d = localDay(iso)
  return d >= from && d <= to
}

/** Ricavi fatturati, incassi, spese e utile per periodo */
export function financeSeries(bs: Bucket[], invoices: InvoiceView[], payments: Payment[], expenses: Expense[]) {
  const idx = bucketIndex(bs)
  const rows = bs.map((b) => ({ key: b.key, label: b.label, revenue: 0, collected: 0, expenses: 0, profit: 0, outstanding: 0 }))
  for (const i of invoices) {
    if (i.status !== 'issued') continue
    const k = idx(i.issueDate)
    if (k >= 0) { rows[k].revenue += i.totals.total - i.totals.stamp; rows[k].outstanding += i.balance }
  }
  for (const p of payments) {
    const k = idx(p.date)
    if (k >= 0) rows[k].collected += p.amount
  }
  for (const e of expenses) {
    const k = idx(e.date)
    if (k >= 0) rows[k].expenses += e.amount
  }
  for (const r of rows) {
    r.revenue = Math.round(r.revenue)
    r.collected = Math.round(r.collected)
    r.expenses = Math.round(r.expenses)
    r.outstanding = Math.round(r.outstanding)
    r.profit = r.revenue - r.expenses
  }
  return rows
}

export function appointmentSeries(bs: Bucket[], appts: Appointment[]) {
  const idx = bucketIndex(bs)
  const rows = bs.map((b) => ({ key: b.key, label: b.label, completed: 0, cancelled: 0, pending: 0, no_show: 0, total: 0 }))
  for (const a of appts) {
    const k = idx(localDay(a.start))
    if (k < 0) continue
    const r = rows[k]
    r.total++
    if (a.status === 'completed') r.completed++
    else if (a.status === 'cancelled') r.cancelled++
    else if (a.status === 'no_show') r.no_show++
    else r.pending++
  }
  return rows
}

/** Nuovi pazienti, pazienti di ritorno (già registrati prima del periodo, con visita nel periodo), totale registrati */
export function patientSeries(bs: Bucket[], patients: Patient[], appts: Appointment[]) {
  const idx = bucketIndex(bs)
  const rows = bs.map((b) => ({ key: b.key, label: b.label, new: 0, returning: 0, total: 0 }))
  for (const p of patients) {
    const k = idx(p.registeredAt)
    if (k >= 0) rows[k].new++
  }
  const regAt = new Map(patients.map((p) => [p.id, p.registeredAt]))
  const seen = bs.map(() => new Set<string>())
  for (const a of appts) {
    if (a.status !== 'completed') continue
    const k = idx(localDay(a.start))
    if (k < 0) continue
    const reg = regAt.get(a.patientId)
    if (reg && reg < bs[k].from) seen[k].add(a.patientId)
  }
  seen.forEach((s, i) => (rows[i].returning = s.size))
  const sorted = patients.map((p) => p.registeredAt).sort()
  let j = 0
  for (const r of rows) {
    const to = bs.find((b) => b.key === r.key)!.to
    while (j < sorted.length && sorted[j] <= to) j++
    r.total = j
  }
  return rows
}

export function treatmentDistribution(appts: Appointment[], treatments: Map<string, Treatment>, categories: TreatmentCategory[], from: string, to: string) {
  const byT = new Map<string, number>()
  const byC = new Map<string, number>()
  const revT = new Map<string, number>()
  for (const a of appts) {
    if (a.status !== 'completed' || !a.treatmentId || !inRange(a.start, from, to)) continue
    const t = treatments.get(a.treatmentId)
    if (!t) continue
    byT.set(t.id, (byT.get(t.id) || 0) + 1)
    byC.set(t.categoryId, (byC.get(t.categoryId) || 0) + 1)
    revT.set(t.id, (revT.get(t.id) || 0) + t.price)
  }
  const top = [...byT.entries()].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, name: treatments.get(id)!.name, count, revenue: revT.get(id) || 0 }))
  const cats = categories.map((c) => ({ id: c.id, name: c.name, color: c.color, count: byC.get(c.id) || 0 })).filter((c) => c.count > 0).sort((a, b) => b.count - a.count)
  return { top, cats }
}

export function sumBy<T>(items: T[], fn: (t: T) => number) {
  let s = 0
  for (const i of items) s += fn(i)
  return s
}

/** Granularità adatta alla durata dell'intervallo */
export function autoGranularity(from: string, to: string): Granularity {
  const days = (parseDate(to).getTime() - parseDate(from).getTime()) / 86400000
  if (days <= 35) return 'day'
  if (days <= 120) return 'week'
  if (days <= 800) return 'month'
  return 'year'
}
