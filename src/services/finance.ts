/**
 * Servizi amministrativi: fatture, pagamenti, spese.
 * NOTA: il prototipo NON emette fatture elettroniche (SdI) né invia dati al Sistema Tessera Sanitaria:
 * questi adempimenti richiedono un servizio certificato da integrare lato backend.
 */
import type { Expense, Invoice, InvoiceLine, Payment, PaymentMethod } from '@/types'
import { db } from '@/store/db'
import { audit, latency, requirePerm, ValidationError } from './context'
import { computeStampDuty, fullName, invoiceTotals, paidIndex, round2 } from './derived'
import { nextCode, uid } from '@/utils/id'
import { formatEUR } from '@/utils/format'

const nowISO = () => new Date().toISOString()

export type InvoiceInput = {
  patientId: string
  issueDate: string
  dueDate: string
  lines: Omit<InvoiceLine, 'id'>[]
  notes: string
  appointmentId?: string
}

function validateInvoice(input: InvoiceInput) {
  if (!input.patientId) throw new ValidationError('Seleziona il paziente.')
  if (!input.lines.length) throw new ValidationError('Aggiungi almeno una riga.')
  for (const l of input.lines) {
    if (!l.description.trim()) throw new ValidationError('Ogni riga deve avere una descrizione.')
    if (l.qty <= 0 || l.unitPrice < 0) throw new ValidationError('Quantità e prezzi devono essere positivi.')
    if (l.discountPct < 0 || l.discountPct > 100) throw new ValidationError('Lo sconto deve essere tra 0 e 100%.')
  }
  if (input.dueDate < input.issueDate) throw new ValidationError('La scadenza precede la data di emissione.')
}

function assignNumber(issueDate: string) {
  const s = db()
  const year = Number(issueDate.slice(0, 4))
  const cfg = s.settings.invoice
  const sameYear = s.invoices.filter((i) => i.number && i.number.includes(`-${year}/`))
  const maxN = sameYear.reduce((m, i) => Math.max(m, Number(i.number.split('/').pop()) || 0), 0)
  const n = year === cfg.year ? Math.max(cfg.nextNumber, maxN + 1) : maxN + 1
  return { number: `${cfg.prefix}-${year}/${String(n).padStart(4, '0')}`, next: n + 1, year }
}

export async function saveInvoice(input: InvoiceInput, opts: { id?: string; issue: boolean }) {
  const cu = requirePerm('billing.manage')
  validateInvoice(input)
  await latency()
  const s = db()
  const lines = input.lines.map((l) => ({ ...l, id: uid('il') }))
  const stampDuty = computeStampDuty({ lines }, s.settings)
  let inv: Invoice
  const numbering = opts.issue ? assignNumber(input.issueDate) : null
  if (opts.id) {
    const prev = s.invoices.find((i) => i.id === opts.id)!
    if (prev.status !== 'draft') throw new ValidationError('Una fattura emessa non può essere modificata: annullala ed emettine una nuova.')
    inv = { ...prev, ...input, lines, stampDuty, status: opts.issue ? 'issued' : 'draft', number: numbering?.number ?? '' }
    s.commit({ invoices: s.invoices.map((i) => (i.id === opts.id ? inv : i)) })
  } else {
    inv = { id: uid('inv'), number: numbering?.number ?? '', status: opts.issue ? 'issued' : 'draft', createdBy: cu.staff.id, createdAt: nowISO(), stampDuty, ...input, lines }
    s.commit({ invoices: [inv, ...s.invoices] })
  }
  if (numbering && numbering.year === s.settings.invoice.year) {
    const st = db()
    st.commit({ settings: { ...st.settings, invoice: { ...st.settings.invoice, nextNumber: numbering.next } } })
  }
  const p = s.patients.find((x) => x.id === input.patientId)
  const total = invoiceTotals(inv, s.settings.tax.vatRates).total
  audit({ action: opts.issue ? 'Fattura emessa' : 'Bozza fattura salvata', module: 'Fatturazione', recordId: inv.id, recordLabel: `${inv.number || 'Bozza'} · ${fullName(p)}`, details: formatEUR(total) })
  return inv
}

export async function issueDraft(id: string) {
  const inv = db().invoices.find((i) => i.id === id)!
  return saveInvoice({ patientId: inv.patientId, issueDate: inv.issueDate, dueDate: inv.dueDate, lines: inv.lines, notes: inv.notes, appointmentId: inv.appointmentId }, { id, issue: true })
}

export async function cancelInvoice(id: string, reason: string) {
  requirePerm('billing.manage')
  const s0 = db()
  const paid = paidIndex(s0.payments).get(id) || 0
  if (paid > 0) throw new ValidationError('La fattura ha pagamenti registrati: emetti una nota di credito tramite il servizio di fatturazione elettronica.')
  if (!reason.trim()) throw new ValidationError('Indica il motivo dell’annullamento.')
  await latency()
  const s = db()
  const inv = s.invoices.find((i) => i.id === id)!
  if (inv.status === 'draft') {
    s.commit({ invoices: s.invoices.filter((i) => i.id !== id) })
    audit({ action: 'Bozza fattura eliminata', module: 'Fatturazione', recordId: id })
    return
  }
  s.commit({ invoices: s.invoices.map((i) => (i.id === id ? { ...i, status: 'cancelled', notes: `${i.notes}\nAnnullata: ${reason}`.trim() } : i)) })
  audit({ action: 'Fattura annullata', module: 'Fatturazione', recordId: id, recordLabel: inv.number, details: reason })
}

export async function recordPayment(input: { invoiceId: string; date: string; amount: number; method: PaymentMethod; reference: string }) {
  const cu = requirePerm('payments.manage')
  const s0 = db()
  const inv = s0.invoices.find((i) => i.id === input.invoiceId)
  if (!inv) throw new ValidationError('Fattura non trovata.')
  if (inv.status !== 'issued') throw new ValidationError('Si possono registrare pagamenti solo su fatture emesse.')
  const total = invoiceTotals(inv, s0.settings.tax.vatRates).total
  const paid = paidIndex(s0.payments).get(inv.id) || 0
  const balance = round2(total - paid)
  if (!(input.amount > 0)) throw new ValidationError('L’importo deve essere maggiore di zero.')
  if (input.amount > balance + 0.004) throw new ValidationError(`L’importo supera il saldo residuo (${formatEUR(balance)}).`)
  await latency()
  const s = db()
  const pay: Payment = { id: uid('pay'), code: nextCode('PAG', s.payments, 5), patientId: inv.patientId, recordedBy: cu.staff.id, createdAt: nowISO(), ...input, amount: round2(input.amount) }
  s.commit({ payments: [...s.payments, pay] })
  audit({ action: 'Pagamento registrato', module: 'Pagamenti', recordId: pay.id, recordLabel: `${pay.code} · ${inv.number}`, details: formatEUR(pay.amount) })
  return pay
}

export async function deletePayment(id: string, reason: string) {
  requirePerm('billing.manage')
  if (!reason.trim()) throw new ValidationError('Indica il motivo dello storno.')
  await latency()
  const s = db()
  const p = s.payments.find((x) => x.id === id)!
  s.commit({ payments: s.payments.filter((x) => x.id !== id) })
  audit({ action: 'Pagamento stornato', module: 'Pagamenti', recordId: id, recordLabel: p.code, details: `${formatEUR(p.amount)} — ${reason}` })
}

export async function saveExpense(input: Omit<Expense, 'id' | 'code' | 'recordedBy'> & { id?: string }) {
  const cu = requirePerm('expenses.manage')
  if (!input.description.trim()) throw new ValidationError('La descrizione è obbligatoria.')
  if (!(input.amount > 0)) throw new ValidationError('L’importo deve essere maggiore di zero.')
  await latency()
  const s = db()
  if (input.id) s.commit({ expenses: s.expenses.map((e) => (e.id === input.id ? { ...e, ...input, id: e.id, code: e.code } : e)) })
  else s.commit({ expenses: [{ ...input, id: uid('exp'), code: nextCode('SPE', s.expenses), recordedBy: cu.staff.id }, ...s.expenses] })
  audit({ action: input.id ? 'Spesa modificata' : 'Spesa registrata', module: 'Spese', recordLabel: input.description, details: formatEUR(input.amount) })
}

export async function deleteExpense(id: string) {
  requirePerm('expenses.manage')
  await latency()
  const s = db()
  const e = s.expenses.find((x) => x.id === id)!
  s.commit({ expenses: s.expenses.filter((x) => x.id !== id) })
  audit({ action: 'Spesa eliminata', module: 'Spese', recordLabel: e.description, details: formatEUR(e.amount) })
}
