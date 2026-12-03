import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { AlertCircle, CircleDollarSign, Download, FileText, Hourglass, Plus, Receipt } from 'lucide-react'
import type { InvoiceStatus } from '@/types'
import { useCan } from '@/hooks/useAuth'
import { useInvoiceViews, usePatientMap } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { DateRangePicker, presetRange, type DateRangeValue } from '@/components/common/DateRange'
import { StatCard } from '@/components/common/StatCard'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { InvoiceForm, PaymentModal } from '@/components/finance/FinanceWidgets'
import { invoiceStatus } from '@/lib/labels'
import { fullName, type InvoiceView } from '@/services/derived'
import { audit } from '@/services/context'
import { diffDays, toISODate } from '@/utils/date'
import { formatDate, formatEUR } from '@/utils/format'
import { exportCSV } from '@/utils/csv'
import { cn } from '@/utils/cn'

type Row = InvoiceView & { patientName: string }
const col = createColumnHelper<Row>()

export default function BillingPage() {
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const toast = useToast()
  const navigate = useNavigate()
  const views = useInvoiceViews()
  const pMap = usePatientMap()
  const initial = params.get('status')
  const [range, setRange] = useState<DateRangeValue>(() => presetRange(initial ? '12m' : '90d'))
  const [status, setStatus] = useState(initial === 'overdue' ? 'overdue' : initial === 'open' ? 'open' : 'all')
  const [q, setQ] = useState('')
  const [form, setForm] = useState<{ patientId?: string; appointmentId?: string } | null>(null)
  const [payFor, setPayFor] = useState<string | null>(null)
  const today = toISODate(new Date())

  useEffect(() => {
    if (params.get('new') === '1') {
      if (can('billing.manage')) setForm({ patientId: params.get('patient') ?? undefined, appointmentId: params.get('appointment') ?? undefined })
      ;['new', 'patient', 'appointment'].forEach((k) => params.delete(k)); setParams(params, { replace: true })
    }
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo<Row[]>(() => {
    const t = q.trim().toLowerCase()
    return views
      .filter((i) => {
        const openish = ['issued', 'partially_paid', 'overdue'].includes(i.effectiveStatus)
        if (status === 'open') return openish
        if (status === 'overdue') return i.effectiveStatus === 'overdue'
        if (i.issueDate < range.from || i.issueDate > range.to) return i.status === 'draft' && status === 'draft'
        return status === 'all' || i.effectiveStatus === status
      })
      .map((i) => ({ ...i, patientName: fullName(pMap.get(i.patientId)) }))
      .filter((r) => !t || `${r.number} ${r.patientName} ${r.lines.map((l) => l.description).join(' ')}`.toLowerCase().includes(t))
  }, [views, status, range, q, pMap])

  const inRange = views.filter((i) => i.status === 'issued' && i.issueDate >= range.from && i.issueDate <= range.to)
  const outstanding = views.filter((i) => ['issued', 'partially_paid', 'overdue'].includes(i.effectiveStatus))
  const overdue = views.filter((i) => i.effectiveStatus === 'overdue')

  const columns = useMemo(() => [
    col.accessor('number', { header: 'Numero', cell: ({ row: { original: i } }) => <span className={cn('font-medium whitespace-nowrap', !i.number && 'text-muted italic')}>{i.number || 'Bozza'}</span> }),
    col.accessor('issueDate', { header: 'Data', cell: (c) => <span className="tabular">{formatDate(c.getValue())}</span> }),
    col.accessor('patientName', { header: 'Paziente', cell: ({ row: { original: i } }) => <Link to={`/patients/${i.patientId}?tab=billing`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink hover:underline">{i.patientName}</Link> }),
    col.accessor((r) => r.lines.map((l) => l.description).join(', '), { id: 'desc', header: 'Descrizione', enableSorting: false, cell: (c) => <span className="block max-w-[240px] truncate text-muted">{c.getValue()}</span> }),
    col.accessor((r) => r.totals.total, { id: 'total', header: 'Totale', meta: { align: 'right' }, cell: (c) => <span className="font-medium tabular">{formatEUR(c.getValue())}</span> }),
    col.accessor('balance', { header: 'Da incassare', meta: { align: 'right' }, cell: (c) => <span className={cn('tabular', c.getValue() > 0 ? 'text-ink' : 'text-subtle')}>{formatEUR(c.getValue())}</span> }),
    col.accessor('dueDate', { header: 'Scadenza', cell: ({ row: { original: i } }) => <span className={cn('tabular', i.effectiveStatus === 'overdue' ? 'font-medium text-danger' : 'text-muted')}>{formatDate(i.dueDate)}{i.effectiveStatus === 'overdue' ? ` (+${diffDays(today, i.dueDate)} gg)` : ''}</span> }),
    col.accessor('effectiveStatus', { header: 'Stato', cell: (c) => <StatusBadge def={invoiceStatus[c.getValue()]} /> }),
    col.display({ id: 'pay', header: '', cell: ({ row: { original: i } }) => i.balance > 0 && can('payments.manage') ? <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setPayFor(i.id) }}>Incassa</Button> : null }),
  ], [can, today])

  const doExport = () => {
    exportCSV(`fatture_${range.from}_${range.to}`, [
      { header: 'Numero', value: (r: Row) => r.number || 'Bozza' }, { header: 'Data', value: (r: Row) => formatDate(r.issueDate) }, { header: 'Paziente', value: (r: Row) => r.patientName },
      { header: 'Imponibile', value: (r: Row) => r.totals.taxable.toFixed(2).replace('.', ',') }, { header: 'IVA', value: (r: Row) => r.totals.vat.toFixed(2).replace('.', ',') },
      { header: 'Bollo', value: (r: Row) => r.totals.stamp.toFixed(2).replace('.', ',') }, { header: 'Totale', value: (r: Row) => r.totals.total.toFixed(2).replace('.', ',') },
      { header: 'Pagato', value: (r: Row) => r.paid.toFixed(2).replace('.', ',') }, { header: 'Scadenza', value: (r: Row) => formatDate(r.dueDate) }, { header: 'Stato', value: (r: Row) => invoiceStatus[r.effectiveStatus].label },
    ], rows)
    audit({ action: 'Esportazione CSV', module: 'Fatturazione', details: `${rows.length} fatture` })
    toast.success('Esportazione completata', `${rows.length} fatture`)
  }

  return (
    <div>
      <PageHeader title="Fatturazione" description="Fatture ai pazienti, incassi e saldi aperti"
        actions={<>{can('data.export') && <Button icon={<Download className="size-4" />} onClick={doExport} disabled={!rows.length}>Esporta CSV</Button>}{can('billing.manage') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm({})}>Nuova fattura</Button>}</>} />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<Receipt />} label="Fatturato nel periodo" value={formatEUR(inRange.reduce((a, i) => a + i.totals.total, 0))} footnote={`${inRange.length} fatture emesse`} />
        <StatCard icon={<CircleDollarSign />} label="Incassato nel periodo" value={formatEUR(inRange.reduce((a, i) => a + i.paid, 0))} footnote="sulle fatture del periodo" />
        <StatCard icon={<Hourglass />} label="Da incassare" value={formatEUR(outstanding.reduce((a, i) => a + i.balance, 0))} footnote={`${outstanding.length} fatture aperte`} to="/billing?status=open" />
        <StatCard icon={<AlertCircle />} label="Scadute" value={formatEUR(overdue.reduce((a, i) => a + i.balance, 0))} footnote={`${overdue.length} fatture`} to="/billing?status=overdue" />
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          {!['open', 'overdue'].includes(status) && <DateRangePicker value={range} onChange={setRange} />}
          <SearchInput value={q} onChange={setQ} placeholder="Cerca numero, paziente, prestazione…" />
          <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Tutti gli stati' }, { value: 'open', label: 'Da incassare (tutte)' }, { value: 'overdue', label: 'Scadute (tutte)' }, ...(Object.keys(invoiceStatus) as InvoiceStatus[]).filter((s) => s !== 'overdue').map((s) => ({ value: s, label: invoiceStatus[s].label }))]} />
          <span className="ml-auto text-xs text-muted">{rows.length} fatture</span>
        </div>
        <DataTable data={rows} columns={columns} resetKey={`${status}|${range.from}|${range.to}|${q}`} initialSort={[{ id: 'issueDate', desc: true }]} minWidth={1080} onRowClick={(i) => navigate(`/billing/${i.id}`)}
          mobileCard={(i) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{i.patientName}</p><p className="text-xs text-muted">{i.number || 'Bozza'} · {formatDate(i.issueDate)}</p></div><div className="text-right"><p className="font-semibold tabular">{formatEUR(i.totals.total)}</p><StatusBadge def={invoiceStatus[i.effectiveStatus]} /></div></div>}
          empty={<EmptyState icon={<FileText className="size-5" />} title="Nessuna fattura" description="Nessuna fattura corrisponde ai filtri selezionati." />} />
      </Card>
      <p className="mt-4 text-xs text-muted">Prototipo: le fatture sono documenti interni. Per l’emissione fiscale e l’invio allo SdI collegare un servizio di fatturazione elettronica; le aliquote vanno verificate con il consulente.</p>
      <InvoiceForm open={!!form} onClose={() => setForm(null)} defaults={form ?? undefined} onSaved={(inv) => navigate(`/billing/${inv.id}`)} />
      <PaymentModal invoiceId={payFor} onClose={() => setPayFor(null)} />
    </div>
  )
}
