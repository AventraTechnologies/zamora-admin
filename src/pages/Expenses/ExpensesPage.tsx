import { useMemo, useState } from 'react'
import { createColumnHelper } from '@tanstack/react-table'
import { Download, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import type { Expense, ExpenseCategory, PaymentMethod } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { DateRangePicker, presetRange, type DateRangeValue } from '@/components/common/DateRange'
import { Card } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Overlay'
import { Field, Input, Select } from '@/components/ui/Form'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { expenseCategory, paymentMethod } from '@/lib/labels'
import { deleteExpense, saveExpense } from '@/services/finance'
import { audit } from '@/services/context'
import { toISODate } from '@/utils/date'
import { formatDate, formatEUR } from '@/utils/format'
import { exportCSV } from '@/utils/csv'

type Row = Expense & { supplierName: string }
const col = createColumnHelper<Row>()

export default function ExpensesPage() {
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const expenses = useDB((s) => s.expenses)
  const suppliers = useDB((s) => s.suppliers)
  const [range, setRange] = useState<DateRangeValue>(() => presetRange('year'))
  const [cat, setCat] = useState('all')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Expense | 'new' | null>(null)

  const inRange = useMemo(() => expenses.filter((e) => e.date >= range.from && e.date <= range.to), [expenses, range])
  const rows = useMemo<Row[]>(() => {
    const t = q.trim().toLowerCase()
    return inRange.filter((e) => cat === 'all' || e.category === cat)
      .map((e) => ({ ...e, supplierName: suppliers.find((s) => s.id === e.supplierId)?.name ?? '' }))
      .filter((r) => !t || `${r.code} ${r.description} ${r.supplierName} ${r.reference}`.toLowerCase().includes(t))
  }, [inRange, cat, q, suppliers])
  const total = inRange.reduce((a, e) => a + e.amount, 0)
  const byCat = (Object.keys(expenseCategory) as ExpenseCategory[]).map((c) => ({ c, v: inRange.filter((e) => e.category === c).reduce((a, e) => a + e.amount, 0) })).sort((a, b) => b.v - a.v)

  const remove = async (e: Expense) => {
    const r = await confirm({ title: 'Eliminare la spesa?', description: `${e.description} · ${formatEUR(e.amount)}`, confirmLabel: 'Elimina spesa' })
    if (!r.ok) return
    try { await deleteExpense(e.id); toast.success('Spesa eliminata') } catch (x) { toast.fromError(x) }
  }

  const columns = useMemo(() => [
    col.accessor('date', { header: 'Data', cell: (c) => <span className="tabular">{formatDate(c.getValue())}</span> }),
    col.accessor('description', { header: 'Descrizione', cell: ({ row: { original: e } }) => <div className="max-w-[300px]"><p className="truncate font-medium text-ink">{e.description}</p>{e.supplierName && <p className="truncate text-xs text-muted">{e.supplierName}</p>}</div> }),
    col.accessor('category', { header: 'Categoria', cell: (c) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className="size-2 rounded-full" style={{ background: expenseCategory[c.getValue()].color }} />{expenseCategory[c.getValue()].label}</span> }),
    col.accessor('method', { header: 'Metodo', cell: (c) => <span className="text-muted">{paymentMethod[c.getValue()]}</span> }),
    col.accessor('reference', { header: 'Riferimento', cell: (c) => <span className="text-muted">{c.getValue() || '—'}</span> }),
    col.accessor('amount', { header: 'Importo', meta: { align: 'right' }, cell: (c) => <span className="font-semibold tabular">{formatEUR(c.getValue())}</span> }),
    col.display({ id: 'a', header: '', cell: ({ row: { original: e } }) => can('expenses.manage') ? <div className="flex justify-end gap-0.5" onClick={(ev) => ev.stopPropagation()}><IconButton size="sm" label="Modifica spesa" onClick={() => setEdit(e)}><Pencil className="size-4" /></IconButton><IconButton size="sm" label="Elimina spesa" onClick={() => remove(e)}><Trash2 className="size-4" /></IconButton></div> : null }),
  ], [can]) // eslint-disable-line react-hooks/exhaustive-deps

  const doExport = () => {
    exportCSV(`spese_${range.from}_${range.to}`, [
      { header: 'Data', value: (r: Row) => formatDate(r.date) }, { header: 'Codice', value: (r: Row) => r.code }, { header: 'Descrizione', value: (r: Row) => r.description },
      { header: 'Categoria', value: (r: Row) => expenseCategory[r.category].label }, { header: 'Fornitore', value: (r: Row) => r.supplierName },
      { header: 'Metodo', value: (r: Row) => paymentMethod[r.method] }, { header: 'Importo', value: (r: Row) => r.amount.toFixed(2).replace('.', ',') },
    ], rows)
    audit({ action: 'Esportazione CSV', module: 'Spese', details: `${rows.length} spese` })
    toast.success('Esportazione completata')
  }

  return (
    <div>
      <PageHeader title="Spese" description="Costi dello studio per categoria"
        actions={<>{can('data.export') && <Button icon={<Download className="size-4" />} onClick={doExport} disabled={!rows.length}>Esporta CSV</Button>}{can('expenses.manage') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEdit('new')}>Registra spesa</Button>}</>} />
      <Card className="mb-5 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="text-xs text-muted">Totale spese nel periodo</p><p className="font-display text-2xl font-bold tabular">{formatEUR(total)}</p></div>
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-line">{byCat.filter((x) => x.v > 0).map((x) => <div key={x.c} style={{ width: `${(x.v / (total || 1)) * 100}%`, background: expenseCategory[x.c].color }} title={`${expenseCategory[x.c].label}: ${formatEUR(x.v)}`} />)}</div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
          {byCat.map((x) => <button key={x.c} type="button" onClick={() => setCat(cat === x.c ? 'all' : x.c)} className="flex items-center gap-1.5 text-[12.5px] hover:text-ink aria-pressed:font-semibold" aria-pressed={cat === x.c}><span className="size-2 rounded-full" style={{ background: expenseCategory[x.c].color }} /><span className="text-muted">{expenseCategory[x.c].label}</span><span className="tabular">{formatEUR(x.v)}</span></button>)}
        </div>
      </Card>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <DateRangePicker value={range} onChange={setRange} />
          <SearchInput value={q} onChange={setQ} placeholder="Cerca descrizione, fornitore…" />
          <FilterSelect label="Categoria" value={cat} onChange={setCat} options={[{ value: 'all', label: 'Tutte le categorie' }, ...(Object.keys(expenseCategory) as ExpenseCategory[]).map((c) => ({ value: c, label: expenseCategory[c].label }))]} />
        </div>
        <DataTable data={rows} columns={columns} resetKey={`${range.from}|${range.to}|${cat}|${q}`} initialSort={[{ id: 'date', desc: true }]} minWidth={900} onRowClick={can('expenses.manage') ? (e) => setEdit(e) : undefined}
          mobileCard={(e) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{e.description}</p><p className="text-xs text-muted">{formatDate(e.date)} · {expenseCategory[e.category].label}</p></div><span className="font-semibold tabular">{formatEUR(e.amount)}</span></div>}
          empty={<EmptyState icon={<Wallet className="size-5" />} title="Nessuna spesa" />} />
      </Card>
      <ExpenseForm expense={edit} onClose={() => setEdit(null)} />
    </div>
  )
}

function ExpenseForm({ expense, onClose }: { expense: Expense | 'new' | null; onClose: () => void }) {
  const toast = useToast()
  const suppliers = useDB((s) => s.suppliers)
  const isNew = expense === 'new'
  const init = () => expense && expense !== 'new'
    ? { date: expense.date, category: expense.category, description: expense.description, amount: String(expense.amount), supplierId: expense.supplierId ?? '', method: expense.method, reference: expense.reference }
    : { date: toISODate(new Date()), category: 'supplier' as ExpenseCategory, description: '', amount: '', supplierId: '', method: 'bank_transfer' as PaymentMethod, reference: '' }
  const [f, setF] = useState(init)
  const [key, setKey] = useState<unknown>(null)
  if (key !== expense) { setKey(expense); setF(init()) }
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  if (!expense) return null
  const submit = async () => {
    const e: Record<string, string> = {}
    const amount = Number(f.amount.replace(',', '.'))
    if (!f.description.trim()) e.description = 'Inserisci una descrizione'
    if (!(amount > 0)) e.amount = 'Importo maggiore di zero'
    setErr(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try { await saveExpense({ ...f, amount, supplierId: f.supplierId || undefined, id: isNew ? undefined : (expense as Expense).id }); toast.success(isNew ? 'Spesa registrata' : 'Spesa aggiornata'); onClose() } catch (x) { toast.fromError(x) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={isNew ? 'Registra spesa' : 'Modifica spesa'} footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>{isNew ? 'Registra spesa' : 'Salva modifiche'}</Button></>}>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Descrizione" required error={err.description} className="col-span-2">{(p) => <Input {...p} data-autofocus value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
        <Field label="Importo (€)" required error={err.amount}>{(p) => <Input {...p} inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />}</Field>
        <Field label="Data" required>{(p) => <Input {...p} type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />}</Field>
        <Field label="Categoria">{(p) => <Select {...p} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as ExpenseCategory })}>{(Object.keys(expenseCategory) as ExpenseCategory[]).map((c) => <option key={c} value={c}>{expenseCategory[c].label}</option>)}</Select>}</Field>
        <Field label="Metodo">{(p) => <Select {...p} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as PaymentMethod })}>{(Object.keys(paymentMethod) as PaymentMethod[]).map((m) => <option key={m} value={m}>{paymentMethod[m]}</option>)}</Select>}</Field>
        <Field label="Fornitore">{(p) => <Select {...p} value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}><option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}</Field>
        <Field label="Riferimento documento">{(p) => <Input {...p} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="n. fattura fornitore" />}</Field>
      </div>
    </Modal>
  )
}
