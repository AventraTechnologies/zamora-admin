import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { Invoice, InvoiceLine, PaymentMethod } from '@/types'
import { useDB } from '@/store/db'
import { useInvoiceViews, useVisiblePatients } from '@/hooks/data'
import { SlideOver, Modal } from '@/components/ui/Overlay'
import { Button, IconButton } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Form'
import { Combobox } from '@/components/ui/Combobox'
import { Avatar } from '@/components/ui/Avatar'
import { Callout } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { paymentMethod } from '@/lib/labels'
import { computeStampDuty, fullName, invoiceTotals, round2 } from '@/services/derived'
import { recordPayment, saveInvoice } from '@/services/finance'
import { addDays, toISODate } from '@/utils/date'
import { formatDate, formatEUR } from '@/utils/format'

type LineDraft = Omit<InvoiceLine, 'id'> & { key: string }
const k = () => Math.random().toString(36).slice(2)

export function InvoiceForm({ open, onClose, invoice, defaults, onSaved }: { open: boolean; onClose: () => void; invoice?: Invoice; defaults?: { patientId?: string; appointmentId?: string }; onSaved?: (inv: Invoice) => void }) {
  const toast = useToast()
  const patients = useVisiblePatients()
  const treatments = useDB((s) => s.treatments).filter((t) => t.active)
  const inventory = useDB((s) => s.inventory).filter((i) => !i.archived)
  const appointments = useDB((s) => s.appointments)
  const settings = useDB((s) => s.settings)
  const vatRates = settings.tax.vatRates
  const [patientId, setPatientId] = useState('')
  const [appointmentId, setAppointmentId] = useState<string | undefined>()
  const [issueDate, setIssueDate] = useState(toISODate(new Date()))
  const [dueDate, setDueDate] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([])
  const [busy, setBusy] = useState<null | 'draft' | 'issue'>(null)

  useEffect(() => {
    if (!open) return
    if (invoice) {
      setPatientId(invoice.patientId); setAppointmentId(invoice.appointmentId); setIssueDate(invoice.issueDate); setDueDate(invoice.dueDate); setNotes(invoice.notes)
      setLines(invoice.lines.map((l) => ({ ...l, key: l.id })))
    } else {
      const today = toISODate(new Date())
      const appt = appointments.find((a) => a.id === defaults?.appointmentId)
      const tr = treatments.find((t) => t.id === appt?.treatmentId)
      setPatientId(defaults?.patientId ?? appt?.patientId ?? ''); setAppointmentId(appt?.id); setIssueDate(today)
      setDueDate(toISODate(addDays(new Date(), settings.invoice.paymentTermsDays))); setNotes('')
      setLines(tr ? [{ key: k(), kind: 'treatment', refId: tr.id, description: tr.name, qty: 1, unitPrice: tr.price, discountPct: 0, vatRateId: settings.tax.defaultTreatmentVatRateId }] : [])
    }
  }, [open, invoice]) // eslint-disable-line react-hooks/exhaustive-deps

  const totals = useMemo(() => {
    const stamp = computeStampDuty({ lines: lines as unknown as InvoiceLine[] }, settings)
    return invoiceTotals({ lines: lines as unknown as InvoiceLine[], stampDuty: stamp }, vatRates)
  }, [lines, settings, vatRates])

  const upd = (key: string, patch: Partial<LineDraft>) => setLines((l) => l.map((x) => (x.key === key ? { ...x, ...patch } : x)))
  const addFrom = (v: string) => {
    if (!v) return
    const [kind, id] = v.split(':')
    if (kind === 'treatment') { const t = treatments.find((x) => x.id === id)!; setLines((l) => [...l, { key: k(), kind: 'treatment', refId: t.id, description: t.name, qty: 1, unitPrice: t.price, discountPct: 0, vatRateId: settings.tax.defaultTreatmentVatRateId }]) }
    else if (kind === 'product') { const i = inventory.find((x) => x.id === id)!; setLines((l) => [...l, { key: k(), kind: 'product', refId: i.id, description: i.name, qty: 1, unitPrice: round2(i.unitCost * 1.6), discountPct: 0, vatRateId: settings.tax.defaultProductVatRateId }]) }
  }
  const addCustom = () => setLines((l) => [...l, { key: k(), kind: 'custom', description: '', qty: 1, unitPrice: 0, discountPct: 0, vatRateId: settings.tax.defaultTreatmentVatRateId }])

  const save = async (issue: boolean) => {
    if (!patientId) return toast.error('Seleziona il paziente')
    if (!lines.length) return toast.error('Aggiungi almeno una riga')
    if (lines.some((l) => !l.description.trim())) return toast.error('Completa la descrizione di ogni riga')
    setBusy(issue ? 'issue' : 'draft')
    try {
      const inv = await saveInvoice({ patientId, issueDate, dueDate, notes, appointmentId, lines: lines.map(({ key: _k, ...l }) => l) }, { id: invoice?.id, issue })
      toast.success(issue ? `Fattura ${inv.number} emessa` : 'Bozza salvata', formatEUR(totals.total))
      onClose(); onSaved?.(inv)
    } catch (e) { toast.fromError(e) } finally { setBusy(null) }
  }

  const options = [
    ...treatments.map((t) => ({ value: `treatment:${t.id}`, label: t.name, description: `Trattamento · ${formatEUR(t.price)}` })),
    ...inventory.map((i) => ({ value: `product:${i.id}`, label: i.name, description: 'Prodotto da magazzino' })),
  ]
  const appt = appointments.find((a) => a.id === appointmentId)

  return (
    <SlideOver open={open} onClose={onClose} width="xl" title={invoice ? 'Modifica bozza' : 'Nuova fattura'} description="Documento interno: l’invio al Sistema di Interscambio (SdI) avviene tramite il servizio di fatturazione elettronica dello studio."
      footer={<><span className="mr-auto text-[13px]">Totale <span className="font-semibold tabular">{formatEUR(totals.total)}</span></span><Button onClick={onClose}>Annulla</Button><Button loading={busy === 'draft'} onClick={() => save(false)}>Salva bozza</Button><Button variant="primary" loading={busy === 'issue'} onClick={() => save(true)}>Emetti fattura</Button></>}>
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-[1fr_160px_160px]">
          <Field label="Paziente" required>{(p) => <Combobox id={p.id} value={patientId} onChange={setPatientId} disabled={!!invoice} placeholder="Cerca paziente…" options={patients.map((x) => ({ value: x.id, label: `${x.lastName} ${x.firstName}`, description: x.code, leading: <Avatar first={x.firstName} last={x.lastName} size="xs" /> }))} />}</Field>
          <Field label="Data emissione" required>{(p) => <Input {...p} type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />}</Field>
          <Field label="Scadenza" required error={dueDate < issueDate ? 'Precede l’emissione' : undefined}>{(p) => <Input {...p} type="date" min={issueDate} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />}</Field>
        </div>
        {appt && <p className="text-xs text-muted">Collegata all’appuntamento {appt.code} del {formatDate(appt.start)}</p>}

        <div>
          <p className="mb-2 text-[13px] font-semibold">Righe</p>
          <div className="space-y-2">
            {lines.length === 0 && <p className="rounded-lg border border-dashed border-line p-4 text-center text-[13px] text-muted">Aggiungi un trattamento, un prodotto o una riga libera.</p>}
            {lines.map((l) => (
              <div key={l.key} className="grid grid-cols-2 gap-2 rounded-lg border border-line p-3 sm:grid-cols-[1fr_64px_100px_72px_150px_90px_32px] sm:items-end">
                <Field label="Descrizione" className="col-span-2 sm:col-span-1">{(p) => <Input {...p} value={l.description} onChange={(e) => upd(l.key, { description: e.target.value })} />}</Field>
                <Field label="Q.tà">{(p) => <Input {...p} type="number" min={1} value={l.qty} onChange={(e) => upd(l.key, { qty: Number(e.target.value) })} />}</Field>
                <Field label="Prezzo €">{(p) => <Input {...p} type="number" min={0} step={0.01} value={l.unitPrice} onChange={(e) => upd(l.key, { unitPrice: Number(e.target.value) })} />}</Field>
                <Field label="Sconto %">{(p) => <Input {...p} type="number" min={0} max={100} value={l.discountPct} onChange={(e) => upd(l.key, { discountPct: Number(e.target.value) })} />}</Field>
                <Field label="IVA">{(p) => <Select {...p} value={l.vatRateId} onChange={(e) => upd(l.key, { vatRateId: e.target.value })}>{vatRates.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select>}</Field>
                <p className="pb-2 text-right text-[13px] font-medium tabular">{formatEUR(l.qty * l.unitPrice * (1 - l.discountPct / 100))}</p>
                <IconButton size="sm" label="Rimuovi riga" className="mb-1" onClick={() => setLines((x) => x.filter((y) => y.key !== l.key))}><Trash2 className="size-4" /></IconButton>
              </div>
            ))}
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex-1"><Combobox value="" onChange={addFrom} options={options} placeholder="Aggiungi trattamento o prodotto…" /></div>
              <Button icon={<Plus className="size-4" />} onClick={addCustom}>Riga libera</Button>
            </div>
          </div>
        </div>

        <div className="ml-auto max-w-sm space-y-1.5 rounded-xl bg-canvas p-4 text-[13px]">
          <Row l="Imponibile lordo" v={totals.gross} />
          {totals.discount > 0 && <Row l="Sconti" v={-totals.discount} />}
          {totals.byRate.map((r) => <Row key={r.rate.id} l={`${r.rate.label}${r.rate.rate ? ` su ${formatEUR(r.taxable)}` : ''}`} v={r.vat} />)}
          {totals.stamp > 0 && <Row l="Imposta di bollo" v={totals.stamp} />}
          <div className="flex justify-between border-t border-line pt-2 text-sm font-semibold"><span>Totale documento</span><span className="tabular">{formatEUR(totals.total)}</span></div>
        </div>
        <Field label="Note in fattura">{(p) => <Textarea {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
        <Callout tone="warning">Aliquote, esenzioni e imposta di bollo sono configurabili nelle impostazioni e vanno verificate con il consulente fiscale. Questo gestionale non sostituisce un servizio di fatturazione elettronica conforme.</Callout>
      </div>
    </SlideOver>
  )
}

function Row({ l, v }: { l: string; v: number }) {
  return <div className="flex justify-between gap-3"><span className="text-muted">{l}</span><span className="tabular">{formatEUR(v)}</span></div>
}

export function PaymentModal({ invoiceId, onClose }: { invoiceId: string | null; onClose: () => void }) {
  const toast = useToast()
  const views = useInvoiceViews()
  const inv = views.find((i) => i.id === invoiceId)
  const patient = useDB((s) => s.patients.find((p) => p.id === inv?.patientId))
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('card')
  const [date, setDate] = useState(toISODate(new Date()))
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { if (inv) { setAmount(inv.balance.toFixed(2)); setMethod('card'); setDate(toISODate(new Date())); setReference(''); setErr('') } }, [invoiceId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!inv) return null
  const n = Number(amount.replace(',', '.'))
  const submit = async () => {
    if (!(n > 0)) return setErr('Inserisci un importo maggiore di zero')
    if (n > inv.balance + 0.004) return setErr(`Massimo ${formatEUR(inv.balance)} (saldo residuo)`)
    setBusy(true)
    try { await recordPayment({ invoiceId: inv.id, amount: n, method, date, reference }); toast.success('Pagamento registrato', `${formatEUR(n)} · ${n < inv.balance - 0.004 ? 'pagamento parziale' : 'fattura saldata'}`); onClose() } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Registra pagamento" description={`${inv.number} · ${fullName(patient)} · saldo ${formatEUR(inv.balance)}`}
      footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>Registra pagamento</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Importo (€)" required error={err} hint="Sono ammessi pagamenti parziali">{(p) => <Input {...p} data-autofocus inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setErr('') }} />}</Field>
          <Field label="Data incasso" required>{(p) => <Input {...p} type="date" max={toISODate(new Date())} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
          <Field label="Metodo">{(p) => <Select {...p} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>{(Object.keys(paymentMethod) as PaymentMethod[]).map((m) => <option key={m} value={m}>{paymentMethod[m]}</option>)}</Select>}</Field>
          <Field label="Riferimento">{(p) => <Input {...p} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="es. CRO, n. scontrino POS" />}</Field>
        </div>
        <Callout>Registra un incasso già avvenuto. Il gestionale non elabora pagamenti con carta né verifica i bonifici.</Callout>
      </div>
    </Modal>
  )
}
