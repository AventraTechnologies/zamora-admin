import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Ban, CircleDollarSign, FileCheck2, Pencil, Printer, Undo2 } from 'lucide-react'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useInvoiceViews, useStaffMap } from '@/hooks/data'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { StatusBadge } from '@/components/ui/Badge'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { LogoMark } from '@/components/ui/Logo'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { InvoiceForm, PaymentModal } from '@/components/finance/FinanceWidgets'
import { invoiceStatus, paymentMethod } from '@/lib/labels'
import { fullName } from '@/services/derived'
import { cancelInvoice, deletePayment, issueDraft } from '@/services/finance'
import { audit } from '@/services/context'
import { formatDate, formatDateLong, formatEUR } from '@/utils/format'

export default function InvoiceDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const inv = useInvoiceViews().find((i) => i.id === id)
  const patient = useDB((s) => s.patients.find((p) => p.id === inv?.patientId))
  const payments = useDB((s) => s.payments).filter((p) => p.invoiceId === id).sort((a, b) => a.date.localeCompare(b.date))
  const clinic = useDB((s) => s.settings.clinic)
  const footer = useDB((s) => s.settings.invoice.footer)
  const sMap = useStaffMap()
  const [edit, setEdit] = useState(false)
  const [pay, setPay] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!inv) return <Card className="mx-auto mt-10 max-w-lg"><EmptyState title="Fattura non trovata" description="Potrebbe essere una bozza eliminata." action={<Link to="/billing"><Button>Torna alle fatture</Button></Link>} /></Card>

  const issue = async () => {
    const r = await confirm({ title: 'Emettere la fattura?', description: 'Verrà assegnato il numero progressivo e il documento non sarà più modificabile.', confirmLabel: 'Emetti fattura' })
    if (!r.ok) return
    setBusy(true)
    try { const x = await issueDraft(inv.id); toast.success(`Fattura ${x.number} emessa`) } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  const cancel = async () => {
    const draft = inv.status === 'draft'
    const r = await confirm({ title: draft ? 'Eliminare la bozza?' : `Annullare la fattura ${inv.number}?`, description: draft ? 'La bozza verrà eliminata.' : 'La fattura resterà nello storico come annullata. Se già trasmessa allo SdI è necessaria una nota di credito.', confirmLabel: draft ? 'Elimina bozza' : 'Annulla fattura', reasonLabel: 'Motivo', typeToConfirm: draft ? undefined : inv.number })
    if (!r.ok) return
    try { await cancelInvoice(inv.id, r.reason || 'Bozza eliminata'); toast.success(draft ? 'Bozza eliminata' : 'Fattura annullata'); if (draft) navigate('/billing') } catch (e) { toast.fromError(e) }
  }
  const reverse = async (pid: string, code: string) => {
    const r = await confirm({ title: `Stornare il pagamento ${code}?`, description: 'Il saldo della fattura verrà ricalcolato. L’operazione è registrata nel registro attività.', confirmLabel: 'Storna pagamento', reasonLabel: 'Motivo dello storno' })
    if (!r.ok) return
    try { await deletePayment(pid, r.reason ?? ''); toast.success('Pagamento stornato') } catch (e) { toast.fromError(e) }
  }
  const print = () => { audit({ action: 'Fattura stampata', module: 'Fatturazione', recordId: inv.id, recordLabel: inv.number || 'Bozza' }); window.print() }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Link to="/billing"><Button variant="ghost" icon={<ArrowLeft className="size-4" />}>Fatture</Button></Link>
        <StatusBadge def={invoiceStatus[inv.effectiveStatus]} />
        <div className="ml-auto flex flex-wrap gap-2">
          {can('billing.manage') && inv.status !== 'cancelled' && inv.paid === 0 && <Button variant="ghost" icon={<Ban className="size-4" />} onClick={cancel}>{inv.status === 'draft' ? 'Elimina bozza' : 'Annulla'}</Button>}
          {can('billing.manage') && inv.status === 'draft' && <Button icon={<Pencil className="size-4" />} onClick={() => setEdit(true)}>Modifica</Button>}
          {can('billing.manage') && inv.status === 'draft' && <Button variant="primary" loading={busy} icon={<FileCheck2 className="size-4" />} onClick={issue}>Emetti</Button>}
          {can('payments.manage') && inv.balance > 0 && <Button variant="teal" icon={<CircleDollarSign className="size-4" />} onClick={() => setPay(true)}>Registra pagamento</Button>}
          <Button icon={<Printer className="size-4" />} onClick={print}>Stampa / PDF</Button>
        </div>
      </div>
      <h1 className="sr-only">Fattura {inv.number || 'bozza'}</h1>

      <article className="print-area relative overflow-hidden rounded-xl border border-line bg-white p-8 shadow-card sm:p-10">
        {inv.status !== 'issued' && <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center"><span className="-rotate-[24deg] text-6xl font-black tracking-widest text-danger/10 uppercase">{inv.status === 'draft' ? 'Bozza' : 'Annullata'}</span></div>}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-line pb-6">
          <div className="flex items-center gap-3">
            {clinic.logoDataUrl ? <img src={clinic.logoDataUrl} alt="" className="h-12 w-auto" /> : <LogoMark className="size-11" />}
            <div>
              <p className="font-display text-lg font-bold">{clinic.legalName || clinic.name}</p>
              <p className="text-xs text-muted">{clinic.address}, {clinic.postalCode} {clinic.city} ({clinic.province})</p>
              {(clinic.vatNumber || clinic.fiscalCode) && <p className="text-xs text-muted">{clinic.vatNumber && `P. IVA ${clinic.vatNumber}`}{clinic.vatNumber && clinic.fiscalCode && " · "}{clinic.fiscalCode && `C.F. ${clinic.fiscalCode}`}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs tracking-wide text-muted uppercase">Fattura</p>
            <p className="font-display text-xl font-bold">{inv.number || 'Bozza'}</p>
            <p className="text-[13px] text-muted">del {formatDateLong(inv.issueDate)}</p>
          </div>
        </header>
        <section className="grid gap-6 py-6 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-subtle uppercase">Intestatario</p>
            <p className="mt-1 font-semibold"><Link to={`/patients/${inv.patientId}`} className="hover:underline">{fullName(patient)}</Link></p>
            <p className="text-[13px] text-muted">{patient?.address}{patient?.address ? `, ${patient.postalCode} ${patient.city}` : ''}</p>
            <p className="text-[13px] text-muted">{patient?.code}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-[11px] font-semibold tracking-wide text-subtle uppercase">Pagamento</p>
            <p className="mt-1 text-[13px]">Scadenza {formatDate(inv.dueDate)}</p>
            <p className="text-[13px] text-muted">Pagato {formatEUR(inv.paid)} · Saldo {formatEUR(inv.balance)}</p>
          </div>
        </section>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead><tr className="border-b border-ink/20 text-left text-[11.5px] tracking-wide text-muted uppercase"><th className="py-2">Descrizione</th><th className="py-2 text-right">Q.tà</th><th className="py-2 text-right">Prezzo</th><th className="py-2 text-right">Sconto</th><th className="py-2 text-right">IVA</th><th className="py-2 text-right">Importo</th></tr></thead>
            <tbody>
              {inv.lines.map((l) => (
                <tr key={l.id} className="border-b border-line">
                  <td className="py-2.5 pr-3">{l.description}</td>
                  <td className="py-2.5 text-right tabular">{l.qty}</td>
                  <td className="py-2.5 text-right tabular">{formatEUR(l.unitPrice)}</td>
                  <td className="py-2.5 text-right tabular">{l.discountPct ? `${l.discountPct}%` : '—'}</td>
                  <td className="py-2.5 text-right text-xs text-muted">{inv.totals.byRate.find((r) => r.rate.id === l.vatRateId)?.rate.label ?? '—'}</td>
                  <td className="py-2.5 text-right font-medium tabular">{formatEUR(l.qty * l.unitPrice * (1 - l.discountPct / 100))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-6 ml-auto max-w-xs space-y-1.5 text-[13px]">
          <div className="flex justify-between"><span className="text-muted">Imponibile</span><span className="tabular">{formatEUR(inv.totals.taxable)}</span></div>
          {inv.totals.byRate.filter((r) => r.vat > 0).map((r) => <div key={r.rate.id} className="flex justify-between"><span className="text-muted">{r.rate.label}</span><span className="tabular">{formatEUR(r.vat)}</span></div>)}
          {inv.totals.stamp > 0 && <div className="flex justify-between"><span className="text-muted">Imposta di bollo</span><span className="tabular">{formatEUR(inv.totals.stamp)}</span></div>}
          <div className="flex justify-between border-t border-ink/20 pt-2 text-base font-bold"><span>Totale</span><span className="tabular">{formatEUR(inv.totals.total)}</span></div>
        </div>
        {inv.totals.byRate.some((r) => r.rate.rate === 0) && <p className="mt-6 text-xs text-muted">Operazione esente IVA ai sensi dell’art. 10, n. 18, DPR 633/1972 (da verificare con il consulente fiscale).</p>}
        {inv.notes && <p className="mt-3 text-xs whitespace-pre-line text-muted">{inv.notes}</p>}
        <p className="mt-8 border-t border-line pt-4 text-[11px] text-subtle">{footer}</p>
      </article>

      <Card className="no-print mt-6">
        <CardHeader title="Pagamenti registrati" description={`${payments.length} pagamenti · saldo ${formatEUR(inv.balance)}`} />
        {payments.length === 0 ? <EmptyState title="Nessun pagamento" description={inv.status === 'issued' ? 'Registra un incasso quando il paziente paga.' : undefined} /> : (
          <ul className="divide-y divide-line">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-[13px]">
                <span className="w-24 tabular">{formatDate(p.date)}</span>
                <span className="font-mono text-xs text-muted">{p.code}</span>
                <span className="flex-1 text-muted">{paymentMethod[p.method]}{p.reference ? ` · ${p.reference}` : ''} · {fullName(sMap.get(p.recordedBy))}</span>
                <span className="font-semibold tabular">{formatEUR(p.amount)}</span>
                {can('billing.manage') && <Button size="sm" variant="ghost" icon={<Undo2 className="size-3.5" />} onClick={() => reverse(p.id, p.code)}>Storna</Button>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {inv.effectiveStatus === 'overdue' && <Callout tone="danger" className="no-print mt-4">Fattura scaduta. I solleciti vanno inviati manualmente: il gestionale non invia email o messaggi automatici.</Callout>}
      <InvoiceForm open={edit} onClose={() => setEdit(false)} invoice={inv} />
      {pay && <PaymentModal invoiceId={inv.id} onClose={() => setPay(false)} />}
    </div>
  )
}
