import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { Banknote, CreditCard, Download, Landmark, Plus, Wallet } from 'lucide-react'
import type { Payment, PaymentMethod } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useInvoiceViews, usePatientMap, useStaffMap } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { DateRangePicker, presetRange, type DateRangeValue } from '@/components/common/DateRange'
import { StatCard } from '@/components/common/StatCard'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Overlay'
import { Field } from '@/components/ui/Form'
import { Combobox } from '@/components/ui/Combobox'
import { useToast } from '@/components/ui/Toast'
import { PaymentModal } from '@/components/finance/FinanceWidgets'
import { paymentMethod } from '@/lib/labels'
import { fullName } from '@/services/derived'
import { audit } from '@/services/context'
import { formatDate, formatEUR } from '@/utils/format'
import { exportCSV } from '@/utils/csv'

type Row = Payment & { patientName: string; invoiceNumber: string; staffName: string }
const col = createColumnHelper<Row>()

export default function PaymentsPage() {
  const can = useCan()
  const toast = useToast()
  const payments = useDB((s) => s.payments)
  const invoices = useInvoiceViews()
  const pMap = usePatientMap()
  const sMap = useStaffMap()
  const [range, setRange] = useState<DateRangeValue>(() => presetRange('month'))
  const [method, setMethod] = useState('all')
  const [q, setQ] = useState('')
  const [pick, setPick] = useState(false)
  const [picked, setPicked] = useState('')
  const [payFor, setPayFor] = useState<string | null>(null)

  const rows = useMemo<Row[]>(() => {
    const t = q.trim().toLowerCase()
    return payments
      .filter((p) => p.date >= range.from && p.date <= range.to && (method === 'all' || p.method === method))
      .map((p) => ({ ...p, patientName: fullName(pMap.get(p.patientId)), invoiceNumber: invoices.find((i) => i.id === p.invoiceId)?.number ?? '—', staffName: fullName(sMap.get(p.recordedBy)) }))
      .filter((r) => !t || `${r.code} ${r.patientName} ${r.invoiceNumber} ${r.reference}`.toLowerCase().includes(t))
  }, [payments, range, method, q, pMap, sMap, invoices])
  const by = (m: PaymentMethod) => rows.filter((r) => r.method === m).reduce((a, r) => a + r.amount, 0)
  const open = invoices.filter((i) => i.balance > 0)

  const columns = useMemo(() => [
    col.accessor('date', { header: 'Data', cell: (c) => <span className="tabular">{formatDate(c.getValue())}</span> }),
    col.accessor('code', { header: 'Codice', cell: (c) => <span className="font-mono text-xs text-muted">{c.getValue()}</span> }),
    col.accessor('patientName', { header: 'Paziente', cell: ({ row: { original: r } }) => <Link to={`/patients/${r.patientId}?tab=billing`} className="font-medium text-ink hover:underline">{r.patientName}</Link> }),
    col.accessor('invoiceNumber', { header: 'Fattura', cell: ({ row: { original: r } }) => <Link to={`/billing/${r.invoiceId}`} className="whitespace-nowrap text-teal-700 hover:underline">{r.invoiceNumber}</Link> }),
    col.accessor('method', { header: 'Metodo', cell: (c) => paymentMethod[c.getValue()] }),
    col.accessor('reference', { header: 'Riferimento', cell: (c) => <span className="text-muted">{c.getValue() || '—'}</span> }),
    col.accessor('staffName', { header: 'Registrato da', cell: (c) => <span className="whitespace-nowrap text-muted">{c.getValue()}</span> }),
    col.accessor('amount', { header: 'Importo', meta: { align: 'right' }, cell: (c) => <span className="font-semibold tabular">{formatEUR(c.getValue())}</span> }),
  ], [])

  const doExport = () => {
    exportCSV(`pagamenti_${range.from}_${range.to}`, [
      { header: 'Data', value: (r: Row) => formatDate(r.date) }, { header: 'Codice', value: (r: Row) => r.code }, { header: 'Paziente', value: (r: Row) => r.patientName },
      { header: 'Fattura', value: (r: Row) => r.invoiceNumber }, { header: 'Metodo', value: (r: Row) => paymentMethod[r.method] }, { header: 'Riferimento', value: (r: Row) => r.reference },
      { header: 'Importo', value: (r: Row) => r.amount.toFixed(2).replace('.', ',') },
    ], rows)
    audit({ action: 'Esportazione CSV', module: 'Pagamenti', details: `${rows.length} pagamenti` })
    toast.success('Esportazione completata')
  }

  return (
    <div>
      <PageHeader title="Pagamenti" description="Incassi registrati dai pazienti · pagamenti parziali ammessi"
        actions={<>{can('data.export') && <Button icon={<Download className="size-4" />} onClick={doExport} disabled={!rows.length}>Esporta CSV</Button>}{can('payments.manage') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => { setPicked(''); setPick(true) }}>Registra pagamento</Button>}</>} />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<Wallet />} label="Incassato nel periodo" value={formatEUR(rows.reduce((a, r) => a + r.amount, 0))} footnote={`${rows.length} pagamenti`} />
        <StatCard icon={<CreditCard />} label="Carta / POS" value={formatEUR(by('card'))} footnote="nel periodo" />
        <StatCard icon={<Landmark />} label="Bonifico" value={formatEUR(by('bank_transfer'))} footnote="nel periodo" />
        <StatCard icon={<Banknote />} label="Contanti" value={formatEUR(by('cash'))} footnote="nel periodo" />
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <DateRangePicker value={range} onChange={setRange} />
          <SearchInput value={q} onChange={setQ} placeholder="Cerca paziente, fattura, riferimento…" />
          <FilterSelect label="Metodo" value={method} onChange={setMethod} options={[{ value: 'all', label: 'Tutti i metodi' }, ...(Object.keys(paymentMethod) as PaymentMethod[]).map((m) => ({ value: m, label: paymentMethod[m] }))]} />
        </div>
        <DataTable data={rows} columns={columns} resetKey={`${range.from}|${range.to}|${method}|${q}`} initialSort={[{ id: 'date', desc: true }]} minWidth={940}
          mobileCard={(r) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{r.patientName}</p><p className="text-xs text-muted">{formatDate(r.date)} · {paymentMethod[r.method]} · {r.invoiceNumber}</p></div><span className="font-semibold tabular">{formatEUR(r.amount)}</span></div>}
          empty={<EmptyState icon={<Wallet className="size-5" />} title="Nessun pagamento nel periodo" />} />
      </Card>
      <Modal open={pick} onClose={() => setPick(false)} title="Registra pagamento" description="Scegli la fattura da incassare" size="sm"
        footer={<><Button onClick={() => setPick(false)}>Annulla</Button><Button variant="primary" disabled={!picked} onClick={() => { setPick(false); setPayFor(picked) }}>Continua</Button></>}>
        <Field label="Fattura aperta" required>{(p) => <Combobox id={p.id} value={picked} onChange={setPicked} placeholder="Cerca numero o paziente…" emptyText="Nessuna fattura da incassare"
          options={open.map((i) => ({ value: i.id, label: `${i.number} · ${fullName(pMap.get(i.patientId))}`, description: `Saldo ${formatEUR(i.balance)} · scad. ${formatDate(i.dueDate)}` }))} />}</Field>
      </Modal>
      <PaymentModal invoiceId={payFor} onClose={() => setPayFor(null)} />
    </div>
  )
}
