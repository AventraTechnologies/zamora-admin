import { useMemo, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Boxes, CalendarDays, Download, FileBarChart, HandCoins, Printer, Receipt, Stethoscope, UserPlus, Wallet, ArrowLeftRight } from 'lucide-react'
import type { Permission } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useInvoiceViews, usePatientMap, useStaffMap, useTreatmentMap, useVisibleAppointments, useVisiblePatients } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DateRangePicker, presetRange, type DateRangeValue } from '@/components/common/DateRange'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { appointmentStatus, expenseCategory, invoiceStatus, movementType, paymentMethod, stockStatus } from '@/lib/labels'
import { fullName, stockStatusOf } from '@/services/derived'
import { audit } from '@/services/context'
import { toISODate, today } from '@/utils/date'
import { formatDate, formatDateTime, formatEUR, formatNumber } from '@/utils/format'
import { exportCSV } from '@/utils/csv'
import { cn } from '@/utils/cn'

type Col = { header: string; value: (r: any) => string | number | undefined; num?: boolean; money?: boolean }
type Report = { id: string; title: string; description: string; icon: ReactNode; perms: Permission[]; ranged: boolean; cols: Col[]; rows: any[]; totals?: { label: string; value: string }[] }

const localDay = (iso: string) => toISODate(new Date(iso))
const inRange = (d: string, r: DateRangeValue) => d >= r.from && d <= r.to

export default function ReportsPage() {
  const can = useCan()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const range: DateRangeValue = params.get('from') && params.get('to') ? { from: params.get('from')!, to: params.get('to')!, preset: params.get('preset') ?? undefined } as DateRangeValue : presetRange('month')
  const setRange = (r: DateRangeValue) => { params.set('from', r.from); params.set('to', r.to); if (r.preset) params.set('preset', r.preset); else params.delete('preset'); setParams(params, { replace: true }) }

  const appts = useVisibleAppointments()
  const patients = useVisiblePatients()
  const invoices = useInvoiceViews()
  const payments = useDB((s) => s.payments)
  const expenses = useDB((s) => s.expenses)
  const movements = useDB((s) => s.movements)
  const inventory = useDB((s) => s.inventory)
  const medicines = useDB((s) => s.medicines)
  const settings = useDB((s) => s.settings)
  const pMap = usePatientMap()
  const sMap = useStaffMap()
  const tMap = useTreatmentMap()

  const reports = useMemo<Report[]>(() => {
    const ap = appts.filter((a) => inRange(localDay(a.start), range)).sort((a, b) => a.start.localeCompare(b.start))
    const done = ap.filter((a) => a.status === 'completed')
    const byT = new Map<string, { name: string; count: number; value: number }>()
    for (const a of done) {
      const t = a.treatmentId ? tMap.get(a.treatmentId) : undefined
      const k = t?.id ?? 'none'
      const cur = byT.get(k) ?? { name: t?.name ?? 'Visita senza trattamento', count: 0, value: 0 }
      cur.count++; cur.value += t?.price ?? 0; byT.set(k, cur)
    }
    const inv = invoices.filter((i) => i.status !== 'draft' && inRange(i.issueDate, range)).sort((a, b) => a.issueDate.localeCompare(b.issueDate))
    const invIds = new Set(invoices.map((i) => i.id))
    const pay = payments.filter((p) => invIds.has(p.invoiceId) && inRange(p.date, range)).sort((a, b) => a.date.localeCompare(b.date))
    const exp = expenses.filter((e) => inRange(e.date, range)).sort((a, b) => a.date.localeCompare(b.date))
    const mov = movements.filter((m) => inRange(localDay(m.at), range) && (m.itemType === 'inventory' ? can('inventory.view') : can('medicines.view'))).sort((a, b) => a.at.localeCompare(b.at))
    const itemName = (t: string, id: string) => (t === 'inventory' ? inventory.find((i) => i.id === id)?.name : medicines.find((m) => m.id === id)?.name) ?? '—'
    const td = today()
    const stock = [
      ...(can('inventory.view') ? inventory.filter((i) => !i.archived).map((i) => ({ type: 'Materiale', code: i.code, name: i.name, qty: i.quantity, unit: i.unit, min: i.minStock, expiry: i.expiry, value: i.quantity * i.unitCost })) : []),
      ...(can('medicines.view') ? medicines.filter((m: any) => !m.archived).map((m: any) => ({ type: 'Farmaco', code: m.code, name: m.name, qty: m.quantity, unit: m.unit, min: m.minStock, expiry: m.expiry, value: m.quantity * (m.unitCost ?? 0) })) : []),
    ].map((r) => ({ ...r, status: stockStatusOf(r.qty, r.min, r.expiry, settings.inventory.expiryWarningDays, td) })).sort((a, b) => a.name.localeCompare(b.name))
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

    return [
      { id: 'appointments', title: 'Appuntamenti', description: 'Elenco completo degli appuntamenti con stato e medico', icon: <CalendarDays />, perms: ['appointments.view'], ranged: true, rows: ap,
        cols: [{ header: 'Data e ora', value: (a) => formatDateTime(a.start) }, { header: 'Codice', value: (a) => a.code }, { header: 'Paziente', value: (a) => fullName(pMap.get(a.patientId)) }, { header: 'Medico', value: (a) => fullName(sMap.get(a.dentistId), true) }, { header: 'Trattamento', value: (a) => (a.treatmentId ? tMap.get(a.treatmentId)?.name : '—') }, { header: 'Stato', value: (a) => appointmentStatus[a.status as keyof typeof appointmentStatus].label }],
        totals: [{ label: 'Totale', value: formatNumber(ap.length) }, { label: 'Completati', value: formatNumber(done.length) }, { label: 'Non presentati', value: formatNumber(ap.filter((a) => a.status === 'no_show').length) }, { label: 'Annullati', value: formatNumber(ap.filter((a) => a.status === 'cancelled').length) }] },
      { id: 'production', title: 'Prestazioni eseguite', description: 'Trattamenti completati raggruppati, con valore a listino', icon: <Stethoscope />, perms: ['appointments.view', 'treatments.view'], ranged: true, rows: [...byT.values()].sort((a, b) => b.value - a.value),
        cols: [{ header: 'Trattamento', value: (r) => r.name }, { header: 'Quantità', value: (r) => r.count, num: true }, { header: 'Valore a listino', value: (r) => r.value, money: true }],
        totals: [{ label: 'Prestazioni', value: formatNumber(done.length) }, { label: 'Valore a listino', value: formatEUR(sum([...byT.values()].map((r) => r.value))) }] },
      { id: 'patients', title: 'Nuovi pazienti', description: 'Pazienti registrati nel periodo', icon: <UserPlus />, perms: ['patients.view'], ranged: true, rows: patients.filter((p) => inRange(p.registeredAt.slice(0, 10), range)).sort((a, b) => a.registeredAt.localeCompare(b.registeredAt)),
        cols: [{ header: 'Registrato il', value: (p) => formatDate(p.registeredAt) }, { header: 'Codice', value: (p) => p.code }, { header: 'Paziente', value: (p) => fullName(p) }, { header: 'Città', value: (p) => p.city }, { header: 'Telefono', value: (p) => p.phone }] },
      { id: 'invoices', title: 'Fatture emesse', description: 'Registro fatture con imponibile, IVA e stato d’incasso', icon: <Receipt />, perms: ['billing.view'], ranged: true, rows: inv,
        cols: [{ header: 'Numero', value: (i) => i.number }, { header: 'Data', value: (i) => formatDate(i.issueDate) }, { header: 'Paziente', value: (i) => fullName(pMap.get(i.patientId)) }, { header: 'Imponibile', value: (i) => i.totals.taxable, money: true }, { header: 'IVA', value: (i) => i.totals.vat, money: true }, { header: 'Bollo', value: (i) => i.totals.stamp, money: true }, { header: 'Totale', value: (i) => i.totals.total, money: true }, { header: 'Saldo', value: (i) => i.balance, money: true }, { header: 'Stato', value: (i) => invoiceStatus[i.effectiveStatus as keyof typeof invoiceStatus].label }],
        totals: [{ label: 'Fatture', value: formatNumber(inv.length) }, { label: 'Totale emesso', value: formatEUR(sum(inv.filter((i) => i.status !== 'cancelled').map((i) => i.totals.total))) }, { label: 'Da incassare', value: formatEUR(sum(inv.filter((i) => i.status !== 'cancelled').map((i) => i.balance))) }] },
      { id: 'payments', title: 'Incassi', description: 'Pagamenti registrati per metodo', icon: <HandCoins />, perms: ['billing.view'], ranged: true, rows: pay,
        cols: [{ header: 'Data', value: (p) => formatDate(p.date) }, { header: 'Codice', value: (p) => p.code }, { header: 'Paziente', value: (p) => fullName(pMap.get(p.patientId)) }, { header: 'Fattura', value: (p) => invoices.find((i) => i.id === p.invoiceId)?.number }, { header: 'Metodo', value: (p) => paymentMethod[p.method as keyof typeof paymentMethod] }, { header: 'Importo', value: (p) => p.amount, money: true }],
        totals: [{ label: 'Movimenti', value: formatNumber(pay.length) }, { label: 'Totale incassato', value: formatEUR(sum(pay.map((p) => p.amount))) }] },
      { id: 'expenses', title: 'Spese', description: 'Uscite per categoria', icon: <Wallet />, perms: ['expenses.view'], ranged: true, rows: exp,
        cols: [{ header: 'Data', value: (e) => formatDate(e.date) }, { header: 'Categoria', value: (e) => expenseCategory[e.category as keyof typeof expenseCategory].label }, { header: 'Descrizione', value: (e) => e.description }, { header: 'Metodo', value: (e) => paymentMethod[e.method as keyof typeof paymentMethod] }, { header: 'Importo', value: (e) => e.amount, money: true }],
        totals: [{ label: 'Voci', value: formatNumber(exp.length) }, { label: 'Totale spese', value: formatEUR(sum(exp.map((e) => e.amount))) }] },
      { id: 'movements', title: 'Movimenti di magazzino', description: 'Carichi, scarichi e rettifiche', icon: <ArrowLeftRight />, perms: ['inventory.view', 'medicines.view'], ranged: true, rows: mov,
        cols: [{ header: 'Data e ora', value: (m) => formatDateTime(m.at) }, { header: 'Articolo', value: (m) => itemName(m.itemType, m.itemId) }, { header: 'Tipo', value: (m) => movementType[m.type as keyof typeof movementType].label }, { header: 'Variazione', value: (m) => m.delta, num: true }, { header: 'Giacenza dopo', value: (m) => m.balanceAfter, num: true }, { header: 'Causale', value: (m) => m.reason }, { header: 'Riferimento', value: (m) => m.reference }, { header: 'Operatore', value: (m) => fullName(sMap.get(m.staffId)) }],
        totals: [{ label: 'Movimenti', value: formatNumber(mov.length) }] },
      { id: 'stock', title: 'Giacenze attuali', description: 'Situazione di magazzino e farmaci a oggi', icon: <Boxes />, perms: ['inventory.view', 'medicines.view'], ranged: false, rows: stock,
        cols: [{ header: 'Tipo', value: (r) => r.type }, { header: 'Codice', value: (r) => r.code }, { header: 'Articolo', value: (r) => r.name }, { header: 'Quantità', value: (r) => `${r.qty} ${r.unit}` }, { header: 'Scorta minima', value: (r) => r.min, num: true }, { header: 'Scadenza', value: (r) => (r.expiry ? formatDate(r.expiry) : '—') }, { header: 'Valore', value: (r) => r.value, money: true }, { header: 'Stato', value: (r) => stockStatus[r.status as keyof typeof stockStatus].label }],
        totals: [{ label: 'Articoli', value: formatNumber(stock.length) }, { label: 'Valore a costo', value: formatEUR(sum(stock.map((r) => r.value))) }, { label: 'Sotto scorta', value: formatNumber(stock.filter((r) => r.qty <= r.min).length) }] },
    ] satisfies Report[]
  }, [appts, patients, invoices, payments, expenses, movements, inventory, medicines, settings, range, pMap, sMap, tMap, can]) // eslint-disable-line react-hooks/exhaustive-deps

  const available = reports.filter((r) => r.perms.some((p) => can(p)))
  const sel = available.find((r) => r.id === params.get('report')) ?? available[0]
  const pick = (id: string) => { params.set('report', id); setParams(params, { replace: true }) }
  const fmt = (c: Col, r: any) => { const v = c.value(r); return c.money && typeof v === 'number' ? formatEUR(v) : v ?? '' }

  const doExport = () => {
    if (!sel) return
    exportCSV(`report_${sel.id}${sel.ranged ? `_${range.from}_${range.to}` : `_${today()}`}`, sel.cols.map((c) => ({ header: c.header, value: (r: any) => { const v = c.value(r); return typeof v === 'number' && c.money ? v.toFixed(2).replace('.', ',') : v } })), sel.rows)
    audit({ action: 'Esportazione report', module: 'Report', recordLabel: sel.title, details: `${sel.rows.length} righe${sel.ranged ? ` · ${range.from} → ${range.to}` : ''}` })
    toast.success('Report esportato', `${sel.rows.length} righe in CSV`)
  }
  const doPrint = () => { if (!sel) return; audit({ action: 'Stampa report', module: 'Report', recordLabel: sel.title }); window.print() }

  if (!sel) return <EmptyState icon={<FileBarChart className="size-5" />} title="Nessun report disponibile per il tuo ruolo" />

  return (
    <div>
      <div className="no-print">
        <PageHeader title="Report" description="Estrazioni pronte da stampare o esportare in CSV" actions={sel.ranged && <DateRangePicker value={range} onChange={setRange} />} />
        <div className="mb-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {available.map((r) => (
            <button key={r.id} type="button" onClick={() => pick(r.id)} aria-pressed={r.id === sel.id}
              className={cn('flex items-start gap-3 rounded-xl border bg-white p-3.5 text-left transition-colors', r.id === sel.id ? 'border-teal ring-1 ring-teal' : 'border-line hover:border-line-strong')}>
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-4', r.id === sel.id ? 'bg-teal text-white' : 'bg-canvas text-primary')}>{r.icon}</span>
              <span className="min-w-0"><span className="block text-[13.5px] font-medium">{r.title}</span><span className="block text-xs leading-snug text-muted">{r.description}</span></span>
            </button>
          ))}
        </div>
      </div>
      <Card className="print-area">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="print-only text-xs text-muted">{settings.clinic.name} · {settings.clinic.address}, {settings.clinic.city}</p>
            <h2 className="font-display text-lg font-semibold">{sel.title}</h2>
            <p className="text-[13px] text-muted">{sel.ranged ? `Dal ${formatDate(range.from)} al ${formatDate(range.to)}` : `Situazione al ${formatDate(today())}`} · {sel.rows.length} righe</p>
          </div>
          <div className="no-print flex gap-2">
            <Button icon={<Printer className="size-4" />} onClick={doPrint} disabled={!sel.rows.length}>Stampa</Button>
            {can('data.export') && <Button variant="primary" icon={<Download className="size-4" />} onClick={doExport} disabled={!sel.rows.length}>Esporta CSV</Button>}
          </div>
        </div>
        {sel.totals && (
          <dl className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
            {sel.totals.map((t) => <div key={t.label} className="bg-white px-5 py-3"><dt className="text-xs text-muted">{t.label}</dt><dd className="font-display text-lg font-semibold tabular">{t.value}</dd></div>)}
          </dl>
        )}
        {sel.rows.length === 0 ? <EmptyState icon={<FileBarChart className="size-5" />} title="Nessun dato nel periodo" description="Prova ad allargare l’intervallo di date." /> : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[720px] text-[13px]">
              <thead><tr className="border-b border-line bg-canvas/70 text-left text-[11.5px] tracking-wide text-muted uppercase">{sel.cols.map((c) => <th key={c.header} className={cn('px-4 py-2.5 font-medium whitespace-nowrap first:pl-5 last:pr-5', (c.num || c.money) && 'text-right')}>{c.header}</th>)}</tr></thead>
              <tbody>
                {sel.rows.map((r, i) => (
                  <tr key={r.id ?? i} className="border-b border-line last:border-0">
                    {sel.cols.map((c) => <td key={c.header} className={cn('px-4 py-2 first:pl-5 last:pr-5', (c.num || c.money) && 'text-right whitespace-nowrap tabular')}>{fmt(c, r)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Callout className="no-print mt-4">Le esportazioni e le stampe vengono registrate nel registro attività. I file CSV usano il separatore “;” per Excel in italiano. I report non sostituiscono le comunicazioni fiscali obbligatorie.</Callout>
    </div>
  )
}
