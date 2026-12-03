import { parseDate, pad2 } from './date'

const eur = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })
const eur0 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const num = new Intl.NumberFormat('it-IT')
const compact = new Intl.NumberFormat('it-IT', { notation: 'compact', maximumFractionDigits: 1 })

export const formatEUR = (n: number) => eur.format(n || 0)
export const formatEUR0 = (n: number) => eur0.format(n || 0)
export const formatNumber = (n: number) => num.format(n || 0)
export const formatCompact = (n: number) => compact.format(n || 0)
export const formatPct = (n: number, digits = 1) => `${(n || 0).toFixed(digits).replace('.', ',')}%`

function toDate(v: string | Date) {
  return typeof v === 'string' ? (v.length <= 10 ? parseDate(v) : new Date(v)) : v
}

/** 03/12/2026 */
export function formatDate(v?: string | Date | null) {
  if (!v) return '—'
  const d = toDate(v)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** 3 dic 2026 */
export function formatDateMedium(v?: string | Date | null) {
  if (!v) return '—'
  return toDate(v).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** mercoledì 3 dicembre 2026 */
export function formatDateLong(v: string | Date) {
  return toDate(v).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatDateTime(v?: string | Date | null) {
  if (!v) return '—'
  const d = toDate(v)
  return `${formatDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function formatTime(v: string | Date) {
  const d = toDate(v)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function relativeTime(v: string | Date) {
  const d = toDate(v)
  const diff = (Date.now() - d.getTime()) / 1000
  const rtf = new Intl.RelativeTimeFormat('it-IT', { numeric: 'auto' })
  const abs = Math.abs(diff)
  if (abs < 60) return 'adesso'
  if (abs < 3600) return rtf.format(-Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(-Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(-Math.round(diff / 86400), 'day')
  return formatDate(d)
}

export function initials(first: string, last?: string) {
  return `${(first || '').charAt(0)}${(last || '').charAt(0)}`.toUpperCase()
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

export function pctChange(curr: number, prev: number) {
  if (!prev) return curr ? 100 : 0
  return ((curr - prev) / Math.abs(prev)) * 100
}
