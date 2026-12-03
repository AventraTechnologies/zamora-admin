import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { AlertTriangle, Archive, ArchiveRestore, Boxes, Download, History, PackageX, Pencil, Plus, Wallet } from 'lucide-react'
import type { InventoryItem, MovementType } from '@/types'
import type { StockStatus } from '@/lib/labels'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useStaffMap } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { StatCard } from '@/components/common/StatCard'
import { Card } from '@/components/ui/Card'
import { Button } from "@/components/ui/Button"
import { EmptyState } from '@/components/ui/Feedback'
import { Tabs } from '@/components/ui/Tabs'
import { SlideOver } from '@/components/ui/Overlay'
import { Field, Input, Select } from '@/components/ui/Form'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { MovementActions, MovementHistory, MovementModal, MovementRow, StockBar, StockFlags } from '@/components/stock/StockWidgets'
import { fullName, stockFlags } from '@/services/derived'
import { saveInventoryItem, setArchived } from '@/services/operations'
import { audit } from '@/services/context'
import { toISODate } from '@/utils/date'
import { formatDate, formatEUR } from '@/utils/format'
import { exportCSV } from '@/utils/csv'

type Row = InventoryItem & { categoryName: string; supplierName: string; value: number; flags: StockStatus[] }
const col = createColumnHelper<Row>()

export default function InventoryPage() {
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const toast = useToast()
  const items = useDB((s) => s.inventory)
  const categories = useDB((s) => s.inventoryCategories)
  const suppliers = useDB((s) => s.suppliers)
  const warnDays = useDB((s) => s.settings.inventory.expiryWarningDays)
  const tab = params.get('tab') === 'movements' ? 'movements' : 'items'
  const initial = params.get('status')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [status, setStatus] = useState(initial === 'low' || initial === 'out' || initial === 'alerts' ? initial : 'all')
  const [showArchived, setShowArchived] = useState(false)
  const [form, setForm] = useState<InventoryItem | 'new' | null>(null)
  const [mv, setMv] = useState<{ item: InventoryItem; type: MovementType } | null>(null)
  const openId = params.get('open')
  const today = toISODate(new Date())

  useEffect(() => {
    if (params.get('new') === '1') { if (can('inventory.manage')) setForm('new'); params.delete('new'); setParams(params, { replace: true }) }
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  const all = useMemo<Row[]>(() => items.map((i) => ({
    ...i, categoryName: categories.find((c) => c.id === i.categoryId)?.name ?? '—', supplierName: suppliers.find((s) => s.id === i.supplierId)?.name ?? '—',
    value: i.quantity * i.unitCost, flags: stockFlags(i.quantity, i.minStock, i.expiry, warnDays, today),
  })), [items, categories, suppliers, warnDays, today])
  const active = all.filter((i) => !i.archived)

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return all.filter((i) => {
      if (i.archived !== showArchived) return false
      if (cat !== 'all' && i.categoryId !== cat) return false
      if (status === 'low' && !i.flags.some((f) => f === 'low' || f === 'out')) return false
      if (status === 'out' && !i.flags.includes('out')) return false
      if (status === 'expiring' && !i.flags.some((f) => f === 'expiring' || f === 'expired')) return false
      if (status === 'alerts' && !i.flags.length) return false
      if (status === 'ok' && i.flags.length) return false
      return !t || `${i.code} ${i.name} ${i.sku} ${i.location} ${i.supplierName}`.toLowerCase().includes(t)
    })
  }, [all, q, cat, status, showArchived])

  const columns = useMemo(() => [
    col.accessor('name', { header: 'Articolo', cell: ({ row: { original: i } }) => <div className="max-w-[300px]"><p className="truncate font-medium text-ink">{i.name}</p><p className="font-mono text-[11px] text-muted">{i.code} · {i.sku}</p></div> }),
    col.accessor('categoryName', { header: 'Categoria', cell: (c) => <span className="whitespace-nowrap">{c.getValue()}</span> }),
    col.accessor('quantity', { header: 'Giacenza', cell: ({ row: { original: i } }) => <StockBar item={i} /> }),
    col.accessor('unitCost', { header: 'Costo unit.', meta: { align: 'right' }, cell: (c) => <span className="tabular">{formatEUR(c.getValue())}</span> }),
    col.accessor('value', { header: 'Valore', meta: { align: 'right' }, cell: (c) => <span className="font-medium tabular">{formatEUR(c.getValue())}</span> }),
    col.accessor('expiry', { header: 'Scadenza', cell: (c) => <span className="tabular text-muted">{c.getValue() ? formatDate(c.getValue()!) : '—'}</span> }),
    col.accessor('flags', { header: 'Stato', enableSorting: false, cell: ({ row: { original: i } }) => <StockFlags item={i} warnDays={warnDays} /> }),
  ], [warnDays])

  const doExport = () => {
    type R = (typeof rows)[number]
    exportCSV(`magazzino_${today}`, [
      { header: 'Codice', value: (r: R) => r.code }, { header: 'Articolo', value: (r: R) => r.name }, { header: 'SKU', value: (r: R) => r.sku },
      { header: 'Categoria', value: (r: R) => r.categoryName }, { header: 'Quantità', value: (r: R) => r.quantity }, { header: 'Unità', value: (r: R) => r.unit },
      { header: 'Minimo', value: (r: R) => r.minStock }, { header: 'Costo unitario', value: (r: R) => r.unitCost.toFixed(2).replace('.', ',') },
      { header: 'Scadenza', value: (r: R) => (r.expiry ? formatDate(r.expiry) : '') }, { header: 'Fornitore', value: (r: R) => r.supplierName }, { header: 'Ubicazione', value: (r: R) => r.location },
    ], rows)
    audit({ action: 'Esportazione CSV', module: 'Magazzino', details: `${rows.length} articoli` })
    toast.success('Inventario esportato')
  }

  const openItem = items.find((i) => i.id === openId)
  const setOpen = (id: string | null) => { if (id) params.set('open', id); else params.delete('open'); setParams(params, { replace: !id }) }
  const setTab = (t: string) => { params.set('tab', t); setParams(params, { replace: true }) }

  return (
    <div>
      <PageHeader title="Magazzino" description="Materiali, strumentario e consumabili · ogni variazione di giacenza è registrata come movimento"
        actions={<>{can('data.export') && <Button icon={<Download className="size-4" />} onClick={doExport}>Esporta CSV</Button>}{can('inventory.manage') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm('new')}>Nuovo articolo</Button>}</>} />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<Boxes />} label="Articoli attivi" value={String(active.length)} footnote={`${categories.length} categorie`} />
        <StatCard icon={<Wallet />} label="Valore magazzino" value={formatEUR(active.reduce((a, i) => a + i.value, 0))} footnote="a costo d’acquisto" />
        <StatCard icon={<AlertTriangle />} label="Sotto scorta" value={String(active.filter((i) => i.flags.includes('low')).length)} footnote="da riordinare" />
        <StatCard icon={<PackageX />} label="Esauriti o in scadenza" value={String(active.filter((i) => i.flags.some((f) => ['out', 'expiring', 'expired'].includes(f))).length)} footnote={`scadenza entro ${warnDays} giorni`} />
      </div>
      <Tabs tabs={[{ id: 'items', label: 'Articoli', icon: <Boxes /> }, { id: 'movements', label: 'Movimenti', icon: <History /> }]} value={tab} onChange={setTab} className="mb-4" layoutId="inv-tabs" />
      {tab === 'movements' ? <AllMovements /> : (
        <Card>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            <SearchInput value={q} onChange={setQ} placeholder="Cerca articolo, SKU, ubicazione…" />
            <FilterSelect label="Categoria" value={cat} onChange={setCat} options={[{ value: 'all', label: 'Tutte le categorie' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
            <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Tutti gli stati' }, { value: 'alerts', label: 'Con avvisi' }, { value: 'low', label: 'Sotto scorta / esauriti' }, { value: 'out', label: 'Esauriti' }, { value: 'expiring', label: 'In scadenza / scaduti' }, { value: 'ok', label: 'Disponibili' }]} />
            <Button size="sm" variant={showArchived ? 'teal' : 'ghost'} aria-pressed={showArchived} icon={<Archive className="size-3.5" />} onClick={() => setShowArchived((v) => !v)}>Archiviati</Button>
            <span className="ml-auto text-xs text-muted">{rows.length} articoli</span>
          </div>
          <DataTable data={rows} columns={columns} resetKey={`${q}|${cat}|${status}|${showArchived}`} initialSort={[{ id: 'name', desc: false }]} minWidth={900}
            onRowClick={(i) => setOpen(i.id)}
            mobileCard={(i) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{i.name}</p><p className="text-xs text-muted">{i.categoryName}</p><div className="mt-1"><StockFlags item={i} warnDays={warnDays} /></div></div><StockBar item={i} /></div>}
            empty={<EmptyState icon={<Boxes className="size-5" />} title="Nessun articolo" description="Nessun articolo corrisponde ai filtri." />} />
        </Card>
      )}
      <ItemDetail item={openItem} onClose={() => setOpen(null)} onEdit={(i) => setForm(i)} onMove={(item, type) => setMv({ item, type })} />
      <ItemForm item={form} onClose={() => setForm(null)} />
      <MovementModal itemType="inventory" item={mv?.item ?? null} initialType={mv?.type} onClose={() => setMv(null)} />
    </div>
  )
}

function AllMovements() {
  const movements = useDB((s) => s.movements)
  const items = useDB((s) => s.inventory)
  const sMap = useStaffMap()
  const [type, setType] = useState('all')
  const [limit, setLimit] = useState(60)
  const list = movements.filter((m) => m.itemType === 'inventory' && (type === 'all' || m.type === type)).sort((a, b) => b.at.localeCompare(a.at))
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <FilterSelect label="Tipo" value={type} onChange={setType} options={[{ value: 'all', label: 'Tutti i movimenti' }, { value: 'in', label: 'Carichi' }, { value: 'out', label: 'Scarichi' }, { value: 'adjustment', label: 'Rettifiche' }]} />
        <span className="ml-auto text-xs text-muted">{list.length} movimenti</span>
      </div>
      {list.length === 0 ? <EmptyState title="Nessun movimento" /> : (
        <ul className="divide-y divide-line">
          {list.slice(0, limit).map((m) => <MovementRow key={m.id} m={m} who={fullName(sMap.get(m.staffId))} name={items.find((i) => i.id === m.itemId)?.name} />)}
        </ul>
      )}
      {list.length > limit && <div className="border-t border-line p-3 text-center"><Button size="sm" variant="ghost" onClick={() => setLimit((l) => l + 100)}>Mostra altri movimenti</Button></div>}
    </Card>
  )
}

function ItemDetail({ item, onClose, onEdit, onMove }: { item?: InventoryItem; onClose: () => void; onEdit: (i: InventoryItem) => void; onMove: (i: InventoryItem, t: MovementType) => void }) {
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const categories = useDB((s) => s.inventoryCategories)
  const suppliers = useDB((s) => s.suppliers)
  const warnDays = useDB((s) => s.settings.inventory.expiryWarningDays)
  if (!item) return <SlideOver open={false} onClose={onClose} title="">{null}</SlideOver>
  const archive = async () => {
    if (!item.archived) {
      const r = await confirm({ title: `Archiviare “${item.name}”?`, description: 'L’articolo non comparirà più nelle liste; lo storico movimenti resta disponibile.', confirmLabel: 'Archivia articolo' })
      if (!r.ok) return
    }
    try { await setArchived('inventory', item.id, !item.archived); toast.success(item.archived ? 'Articolo ripristinato' : 'Articolo archiviato'); onClose() } catch (e) { toast.fromError(e) }
  }
  return (
    <SlideOver open onClose={onClose} width="md" title={item.name} description={`${item.code} · SKU ${item.sku}`}
      footer={can('inventory.manage') ? <div className="flex w-full flex-wrap gap-2"><Button variant="ghost" icon={item.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} onClick={archive}>{item.archived ? 'Ripristina' : 'Archivia'}</Button><Button className="ml-auto" icon={<Pencil className="size-4" />} onClick={() => onEdit(item)}>Modifica dati</Button></div> : undefined}>
      <div className="space-y-6">
        <div className="flex items-center justify-between rounded-xl border border-line p-4">
          <StockBar item={item} />
          <StockFlags item={item} warnDays={warnDays} />
        </div>
        {can('inventory.manage') && !item.archived && <MovementActions onPick={(t) => onMove(item, t)} />}
        <dl className="grid grid-cols-2 gap-4 text-[13px]">
          <div><dt className="text-xs text-muted">Categoria</dt><dd>{categories.find((c) => c.id === item.categoryId)?.name}</dd></div>
          <div><dt className="text-xs text-muted">Fornitore</dt><dd>{suppliers.find((s) => s.id === item.supplierId)?.name ?? '—'}</dd></div>
          <div><dt className="text-xs text-muted">Costo unitario</dt><dd className="tabular">{formatEUR(item.unitCost)}</dd></div>
          <div><dt className="text-xs text-muted">Valore giacenza</dt><dd className="tabular">{formatEUR(item.unitCost * item.quantity)}</dd></div>
          <div><dt className="text-xs text-muted">Scadenza</dt><dd>{item.expiry ? formatDate(item.expiry) : '—'}</dd></div>
          <div><dt className="text-xs text-muted">Ubicazione</dt><dd>{item.location}</dd></div>
        </dl>
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">Storico movimenti</p>
          <MovementHistory itemType="inventory" itemId={item.id} />
        </div>
      </div>
    </SlideOver>
  )
}

function ItemForm({ item, onClose }: { item: InventoryItem | 'new' | null; onClose: () => void }) {
  const toast = useToast()
  const categories = useDB((s) => s.inventoryCategories)
  const suppliers = useDB((s) => s.suppliers).filter((s) => s.active)
  const defMin = useDB((s) => s.settings.inventory.defaultMinStock)
  const blank = { name: '', categoryId: '', sku: '', quantity: 0, unit: 'pz', minStock: defMin, supplierId: '', unitCost: 0, expiry: '', location: '' }
  const [f, setF] = useState(blank)
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const isNew = item === 'new'
  useEffect(() => {
    if (!item) return
    setErr({})
    setF(item === 'new' ? { ...blank, categoryId: categories[0]?.id ?? '' } : { name: item.name, categoryId: item.categoryId, sku: item.sku, quantity: item.quantity, unit: item.unit, minStock: item.minStock, supplierId: item.supplierId ?? '', unitCost: item.unitCost, expiry: item.expiry ?? '', location: item.location })
  }, [item]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof f, v: string | number) => { setF({ ...f, [k]: v }); setErr((e) => ({ ...e, [k]: '' })) }
  const submit = async () => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Inserisci il nome'
    if (!f.unit.trim()) e.unit = 'Indica l’unità'
    if (f.minStock < 0) e.minStock = 'Valore non valido'
    if (f.unitCost < 0) e.unitCost = 'Valore non valido'
    if (isNew && f.quantity < 0) e.quantity = 'Valore non valido'
    setErr(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      await saveInventoryItem({ ...f, supplierId: f.supplierId || undefined, expiry: f.expiry || undefined, id: isNew ? undefined : (item as InventoryItem).id })
      toast.success(isNew ? 'Articolo creato' : 'Articolo aggiornato', f.name); onClose()
    } catch (x) { toast.fromError(x) } finally { setBusy(false) }
  }
  return (
    <SlideOver open={!!item} onClose={onClose} title={isNew ? 'Nuovo articolo' : 'Modifica articolo'} footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>{isNew ? 'Crea articolo' : 'Salva modifiche'}</Button></>}>
      <div className="space-y-4">
        <Field label="Nome" required error={err.name}>{(p) => <Input {...p} value={f.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Categoria" required>{(p) => <Select {...p} value={f.categoryId} onChange={(e) => set('categoryId', e.target.value)}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
          <Field label="SKU / codice fornitore">{(p) => <Input {...p} value={f.sku} onChange={(e) => set('sku', e.target.value)} />}</Field>
          {isNew
            ? <Field label="Giacenza iniziale" error={err.quantity} hint="Registrata come movimento di carico">{(p) => <Input {...p} type="number" min={0} value={f.quantity} onChange={(e) => set('quantity', Number(e.target.value))} />}</Field>
            : <Field label="Giacenza" hint="Si modifica solo con un movimento">{(p) => <Input {...p} value={`${f.quantity} ${f.unit}`} disabled />}</Field>}
          <Field label="Unità" required error={err.unit}>{(p) => <Input {...p} value={f.unit} onChange={(e) => set('unit', e.target.value)} placeholder="pz, conf., ml…" />}</Field>
          <Field label="Scorta minima" error={err.minStock}>{(p) => <Input {...p} type="number" min={0} value={f.minStock} onChange={(e) => set('minStock', Number(e.target.value))} />}</Field>
          <Field label="Costo unitario (€)" error={err.unitCost}>{(p) => <Input {...p} type="number" min={0} step={0.01} value={f.unitCost} onChange={(e) => set('unitCost', Number(e.target.value))} />}</Field>
          <Field label="Scadenza">{(p) => <Input {...p} type="date" value={f.expiry} onChange={(e) => set('expiry', e.target.value)} />}</Field>
          <Field label="Ubicazione">{(p) => <Input {...p} value={f.location} onChange={(e) => set('location', e.target.value)} placeholder="es. Armadio A2" />}</Field>
        </div>
        <Field label="Fornitore abituale">{(p) => <Select {...p} value={f.supplierId} onChange={(e) => set('supplierId', e.target.value)}><option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}</Field>
      </div>
    </SlideOver>
  )
}

