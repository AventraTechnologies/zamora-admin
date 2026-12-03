/**
 * Utilità per le date (fuso dello studio: Europe/Rome — la demo usa l'ora locale del browser).
 * Giorni come stringhe YYYY-MM-DD, istanti come ISO.
 */

export const pad2 = (n: number) => String(n).padStart(2, '0')

export function toISODate(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** Interpreta YYYY-MM-DD come data locale (non UTC) */
export function parseDate(s: string) {
  if (s.length <= 10) {
    const [y, m, d] = s.split('-').map(Number)
    return new Date(y, (m || 1) - 1, d || 1)
  }
  return new Date(s)
}

export function today() {
  return toISODate(new Date())
}

export function startOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function addDays(d: Date, n: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export function addMonths(d: Date, n: number) {
  const x = new Date(d)
  const day = x.getDate()
  x.setDate(1)
  x.setMonth(x.getMonth() + n)
  const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()
  x.setDate(Math.min(day, last))
  return x
}

export function addMinutes(d: Date, n: number) {
  return new Date(d.getTime() + n * 60000)
}

/** Lunedì della settimana */
export function startOfWeek(d: Date) {
  const x = startOfDay(d)
  const dow = (x.getDay() + 6) % 7
  return addDays(x, -dow)
}

export function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

export function endOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999)
}

export function sameDay(a: Date | string, b: Date | string) {
  const da = typeof a === 'string' ? parseDate(a) : a
  const db = typeof b === 'string' ? parseDate(b) : b
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate()
}

export function diffDays(a: Date | string, b: Date | string) {
  const da = startOfDay(typeof a === 'string' ? parseDate(a) : a)
  const db = startOfDay(typeof b === 'string' ? parseDate(b) : b)
  return Math.round((da.getTime() - db.getTime()) / 86400000)
}

export function minutesOfDay(d: Date) {
  return d.getHours() * 60 + d.getMinutes()
}

export function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m || 0)
}

export function minutesToTime(min: number) {
  return `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`
}

/** Combina giorno + orario in un ISO locale */
export function combine(date: string, time: string) {
  const d = parseDate(date)
  const [h, m] = time.split(':').map(Number)
  d.setHours(h, m || 0, 0, 0)
  return d.toISOString()
}

export function timeOf(iso: string) {
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function ageFrom(dob: string) {
  const d = parseDate(dob)
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  const m = now.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--
  return age
}

export function isBetween(iso: string, from: Date, to: Date) {
  const t = (iso.length <= 10 ? parseDate(iso) : new Date(iso)).getTime()
  return t >= from.getTime() && t <= to.getTime()
}

export const WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab']
export const WEEKDAYS_LONG = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato']
export const MONTHS_SHORT = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']
export const MONTHS_LONG = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre']
