import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { Ban, Building2, CheckCircle2, ClipboardList, Mail, PackageCheck, Pencil, Phone, Plus, Send, ShoppingCart, Trash2, Undo2 } from 'lucide-react'
import type { POStatus, PurchaseOrder, StockItemType, Supplier } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useStaffMap } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { Card } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { Tabs } from '@/components/ui/Tabs'
import { Modal, SlideOver } from '@/components/ui/Overlay'
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/Form'
import { Combobox } from '@/components/ui/Combobox'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { poStatus } from '@/lib/labels'
import { fullName, round2 } from '@/services/derived'
import { poTransitions, receivePurchaseOrder, savePurchaseOrder, saveSupplier, setPOStatus } from '@/services/operations'
import { formatDate, formatDateTime, formatEUR } from '@/utils/format'

type Tab = 'suppliers' | 'orders'
const scol = createColumnHelper<Supplier & { orders: number; spent: number }>()
const ocol = createColumnHelper<PurchaseOrder & { supplierName: string; total: number }>()
const poTotal = (po: PurchaseOrder) => round2(po.lines.reduce((a, l) => a + l.qty * l.unitPrice, 0))

export default function SuppliersPage() {
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('tab') === 'orders' ? 'orders' : 'suppliers'
  const setTab = (t: Tab) => { params.set('tab', t); setParams(params, { replace: true }) }
  const pending = useDB((s) => s.purchaseOrders.filter((p) => p.status === 'pending').length)
  return (
    <div>
      <PageHeader title="Fornitori e ordini" description="Anagrafica fornitori e ordini di acquisto · il ricevimento merce aggiorna il magazzino" />
      <Tabs tabs={[{ id: 'suppliers', label: 'Fornitori', icon: <Building2 /> }, { id: 'orders', label: 'Ordini di acquisto', icon: <ShoppingCart />, count: pending || undefined }]} value={tab} onChange={setTab} className="mb-5" layoutId="sup-tabs" />
      {tab === 'orders' ? <OrdersTab /> : <SuppliersTab />}
    </div>
  )
}

/* ───────────── Fornitori ───────────── */
function SuppliersTab() {
  const can = useCan()
  const suppliers = useDB((s) => s.suppliers)
  const orders = useDB((s) => s.purchaseOrders)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('active')
  const [edit, setEdit] = useState<Supplier | 'new' | null>(null)
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return suppliers
      .filter((s) => status === 'all' || (status === 'active') === s.active)
      .map((s) => { const mine = orders.filter((o) => o.supplierId === s.id && o.status !== 'cancelled'); return { ...s, orders: mine.length, spent: mine.filter((o) => ['received', 'partially_received'].includes(o.status)).reduce((a, o) => a + poTotal(o), 0) } })
      .filter((s) => !t || `${s.name} ${s.contact} ${s.products} ${s.email}`.toLowerCase().includes(t))
  }, [suppliers, orders, q, status])
  const columns = useMemo(() => [
    scol.accessor('name', { header: 'Fornitore', cell: ({ row: { original: s } }) => <div className="max-w-[280px]"><p className="font-medium text-ink">{s.name}</p><p className="truncate text-xs text-muted">{s.products}</p></div> }),
    scol.accessor('contact', { header: 'Referente', cell: ({ row: { original: s } }) => <div className="text-[13px]"><p>{s.contact}</p><p className="text-xs text-muted">{s.email}</p></div> }),
    scol.accessor('phone', { header: 'Telefono', cell: (c) => <span className="whitespace-nowrap tabular">{c.getValue()}</span> }),
    scol.accessor('paymentTerms', { header: 'Pagamento', cell: (c) => <span className="whitespace-nowrap text-muted">{c.getValue()}</span> }),
    scol.accessor('orders', { header: 'Ordini', meta: { align: 'right' }, cell: (c) => <span className="tabular">{c.getValue()}</span> }),
    scol.accessor('spent', { header: 'Acquistato', meta: { align: 'right' }, cell: (c) => <span className="font-medium tabular">{formatEUR(c.getValue())}</span> }),
    scol.accessor('active', { header: 'Stato', cell: (c) => <Badge tone={c.getValue() ? 'success' : 'neutral'}>{c.getValue() ? 'Attivo' : 'Non attivo'}</Badge> }),
  ], [])
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <SearchInput value={q} onChange={setQ} placeholder="Cerca fornitore, prodotti…" />
        <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'active', label: 'Attivi' }, { value: 'inactive', label: 'Non attivi' }, { value: 'all', label: 'Tutti' }]} />
        {can('suppliers.manage') && <Button className="ml-auto" size="sm" variant="primary" icon={<Plus className="size-3.5" />} onClick={() => setEdit('new')}>Nuovo fornitore</Button>}
      </div>
      <DataTable data={rows} columns={columns} resetKey={`${q}|${status}`} initialSort={[{ id: 'name', desc: false }]} minWidth={980} onRowClick={(s) => setEdit(s)}
        mobileCard={(s) => <div><p className="font-medium">{s.name}</p><p className="text-xs text-muted">{s.contact} · {s.phone}</p></div>}
        empty={<EmptyState icon={<Building2 className="size-5" />} title="Nessun fornitore" />} />
      <SupplierForm supplier={edit} onClose={() => setEdit(null)} readOnly={!can('suppliers.manage')} />
    </Card>
  )
}

function SupplierForm({ supplier, onClose, readOnly }: { supplier: Supplier | 'new' | null; onClose: () => void; readOnly: boolean }) {
  const toast = useToast()
  const blank = { name: '', contact: '', email: '', phone: '', address: '', vat: '', products: '', paymentTerms: '30 gg data fattura', active: true }
  const [f, setF] = useState(blank)
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const isNew = supplier === 'new'
  useEffect(() => { if (supplier) { setErr({}); setF(supplier === 'new' ? blank : { ...supplier }) } }, [supplier]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof f, v: string | boolean) => { setF({ ...f, [k]: v }); setErr((e) => ({ ...e, [k]: '' })) }
  const submit = async () => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Inserisci la ragione sociale'
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Email non valida'
    if (f.vat && !/^(IT)?\d{11}$/i.test(f.vat.replace(/\s/g, ''))) e.vat = 'Partita IVA: 11 cifre, prefisso IT facoltativo'
    setErr(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try { const { name, contact, email, phone, address, vat, products, paymentTerms, active } = f; await saveSupplier({ name, contact, email, phone, address, vat, products, paymentTerms, active, id: isNew ? undefined : (supplier as Supplier).id }); toast.success(isNew ? 'Fornitore aggiunto' : 'Fornitore aggiornato', f.name); onClose() } catch (x) { toast.fromError(x) } finally { setBusy(false) }
  }
  return (
    <SlideOver open={!!supplier} onClose={onClose} title={isNew ? 'Nuovo fornitore' : readOnly ? f.name : 'Modifica fornitore'} description={!isNew && supplier ? (supplier as Supplier).code : undefined}
      footer={readOnly ? <Button onClick={onClose}>Chiudi</Button> : <><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>{isNew ? 'Aggiungi fornitore' : 'Salva modifiche'}</Button></>}>
      <fieldset disabled={readOnly} className="space-y-4">
        <Field label="Ragione sociale" required error={err.name}>{(p) => <Input {...p} value={f.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Referente">{(p) => <Input {...p} value={f.contact} onChange={(e) => set('contact', e.target.value)} />}</Field>
          <Field label="Partita IVA" error={err.vat}>{(p) => <Input {...p} value={f.vat} onChange={(e) => set('vat', e.target.value)} />}</Field>
          <Field label="Email" error={err.email}>{(p) => <Input {...p} type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />}</Field>
          <Field label="Telefono">{(p) => <Input {...p} type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} />}</Field>
        </div>
        <Field label="Indirizzo">{(p) => <Input {...p} value={f.address} onChange={(e) => set('address', e.target.value)} />}</Field>
        <Field label="Prodotti forniti">{(p) => <Textarea {...p} rows={2} value={f.products} onChange={(e) => set('products', e.target.value)} />}</Field>
        <Field label="Condizioni di pagamento">{(p) => <Input {...p} value={f.paymentTerms} onChange={(e) => set('paymentTerms', e.target.value)} />}</Field>
        <Switch label="Fornitore attivo" checked={f.active} disabled={readOnly} onChange={(v) => set('active', v)} />
        {!isNew && f.email && <a href={`mailto:${f.email}`} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-teal-700 hover:underline"><Mail className="size-4" />Scrivi al fornitore</a>}
        {!isNew && f.phone && <a href={`tel:${f.phone.replace(/\s/g, '')}`} className="ml-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-teal-700 hover:underline"><Phone className="size-4" />Chiama</a>}
      </fieldset>
    </SlideOver>
  )
}

/* ───────────── Ordini ───────────── */
function OrdersTab() {
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const orders = useDB((s) => s.purchaseOrders)
  const suppliers = useDB((s) => s.suppliers)
  const [status, setStatus] = useState(params.get('status') ?? 'open')
  const [q, setQ] = useState('')
  const [form, setForm] = useState<PurchaseOrder | 'new' | null>(null)
  const openId = params.get('open')
  useEffect(() => { if (params.get('new') === '1') { if (can('suppliers.manage')) setForm('new'); params.delete('new'); setParams(params, { replace: true }) } }, [params]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return orders
      .filter((o) => status === 'all' || (status === 'open' ? !['received', 'cancelled'].includes(o.status) : o.status === status))
      .map((o) => ({ ...o, supplierName: suppliers.find((s) => s.id === o.supplierId)?.name ?? '—', total: poTotal(o) }))
      .filter((o) => !t || `${o.code} ${o.supplierName} ${o.lines.map((l) => l.description).join(' ')}`.toLowerCase().includes(t))
  }, [orders, suppliers, status, q])
  const columns = useMemo(() => [
    ocol.accessor('code', { header: 'Ordine', cell: (c) => <span className="font-mono text-xs font-medium whitespace-nowrap">{c.getValue()}</span> }),
    ocol.accessor('createdAt', { header: 'Data', cell: (c) => <span className="tabular">{formatDate(c.getValue())}</span> }),
    ocol.accessor('supplierName', { header: 'Fornitore', cell: (c) => <span className="font-medium text-ink">{c.getValue()}</span> }),
    ocol.accessor('lines', { header: 'Articoli', enableSorting: false, cell: (c) => <span className="block max-w-[260px] truncate text-muted">{c.getValue().map((l) => `${l.qty}× ${l.description}`).join(', ')}</span> }),
    ocol.accessor('total', { header: 'Totale', meta: { align: 'right' }, cell: (c) => <span className="font-medium tabular">{formatEUR(c.getValue())}</span> }),
    ocol.accessor('expectedAt', { header: 'Consegna', cell: (c) => <span className="tabular text-muted">{c.getValue() ? formatDate(c.getValue()!) : '—'}</span> }),
    ocol.accessor('status', { header: 'Stato', cell: (c) => <StatusBadge def={poStatus[c.getValue()]} /> }),
  ], [])
  const setOpen = (id: string | null) => { if (id) params.set('open', id); else params.delete('open'); setParams(params, { replace: !id }) }
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <SearchInput value={q} onChange={setQ} placeholder="Cerca ordine, fornitore, articolo…" />
        <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'open', label: 'Aperti' }, { value: 'all', label: 'Tutti' }, ...(Object.keys(poStatus) as POStatus[]).map((s) => ({ value: s, label: poStatus[s].label }))]} />
        {can('suppliers.manage') && <Button className="ml-auto" size="sm" variant="primary" icon={<Plus className="size-3.5" />} onClick={() => setForm('new')}>Nuovo ordine</Button>}
      </div>
      <DataTable data={rows} columns={columns} resetKey={`${status}|${q}`} initialSort={[{ id: 'createdAt', desc: true }]} minWidth={980} onRowClick={(o) => setOpen(o.id)}
        mobileCard={(o) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="font-medium">{o.supplierName}</p><p className="text-xs text-muted">{o.code} · {formatEUR(o.total)}</p></div><StatusBadge def={poStatus[o.status]} /></div>}
        empty={<EmptyState icon={<ClipboardList className="size-5" />} title="Nessun ordine" />} />
      <OrderDetail id={openId} onClose={() => setOpen(null)} onEdit={(po) => setForm(po)} />
      <OrderForm po={form} onClose={() => setForm(null)} onSaved={(po) => setOpen(po.id)} />
    </Card>
  )
}

function OrderDetail({ id, onClose, onEdit }: { id: string | null; onClose: () => void; onEdit: (po: PurchaseOrder) => void }) {
  const po = useDB((s) => s.purchaseOrders.find((p) => p.id === id))
  const supplier = useDB((s) => s.suppliers.find((x) => x.id === po?.supplierId))
  const sMap = useStaffMap()
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const [receiving, setReceiving] = useState(false)
  if (!po) return <SlideOver open={false} onClose={onClose} title="">{null}</SlideOver>
  const next = poTransitions(po.status)
  const go = async (s: POStatus) => {
    let note: string | undefined
    if (s === 'cancelled') { const r = await confirm({ title: `Annullare l’ordine ${po.code}?`, confirmLabel: 'Annulla ordine', reasonLabel: 'Motivo' }); if (!r.ok) return; note = r.reason }
    try { await setPOStatus(po.id, s, note); toast.success(`Ordine ${poStatus[s].label.toLowerCase()}`) } catch (e) { toast.fromError(e) }
  }
  const total = poTotal(po)
  const canReceive = ['ordered', 'partially_received'].includes(po.status) && can('inventory.manage')
  return (
    <SlideOver open onClose={onClose} width="lg" title={`Ordine ${po.code}`} description={supplier?.name}
      footer={
        <div className="flex w-full flex-wrap gap-2">
          {next.includes('cancelled') && can('suppliers.manage') && <Button variant="ghost" icon={<Ban className="size-4" />} onClick={() => go('cancelled')}>Annulla ordine</Button>}
          <div className="ml-auto flex flex-wrap gap-2">
            {po.status === 'draft' && can('suppliers.manage') && <Button icon={<Pencil className="size-4" />} onClick={() => onEdit(po)}>Modifica</Button>}
            {po.status === 'pending' && can('suppliers.manage') && <Button icon={<Undo2 className="size-4" />} onClick={() => go('draft')}>Riporta in bozza</Button>}
            {next.includes('pending') && can('suppliers.manage') && <Button variant="primary" icon={<Send className="size-4" />} onClick={() => go('pending')}>Invia per approvazione</Button>}
            {next.includes('approved') && (can('purchases.approve') ? <Button variant="teal" icon={<CheckCircle2 className="size-4" />} onClick={() => go('approved')}>Approva ordine</Button> : <Badge tone="warning">In attesa di approvazione</Badge>)}
            {next.includes('ordered') && can('suppliers.manage') && <Button variant="primary" icon={<ShoppingCart className="size-4" />} onClick={() => go('ordered')}>Segna come ordinato</Button>}
            {canReceive && <Button variant="teal" icon={<PackageCheck className="size-4" />} onClick={() => setReceiving(true)}>Registra ricevimento</Button>}
          </div>
        </div>
      }>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3"><StatusBadge def={poStatus[po.status]} /><span className="text-[13px] text-muted">Creato il {formatDate(po.createdAt)} da {fullName(sMap.get(po.createdBy))}</span>{po.expectedAt && <span className="text-[13px] text-muted">· consegna prevista {formatDate(po.expectedAt)}</span>}</div>
        {po.status === 'ordered' && <Callout>L’ordine va inviato al fornitore dai canali abituali (email, portale): il gestionale non lo trasmette automaticamente.</Callout>}
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[520px] text-[13px]">
            <thead><tr className="border-b border-line bg-canvas/70 text-left text-[11.5px] text-muted uppercase"><th className="px-3 py-2">Articolo</th><th className="px-3 py-2 text-right">Q.tà</th><th className="px-3 py-2 text-right">Ricevuti</th><th className="px-3 py-2 text-right">Prezzo</th><th className="px-3 py-2 text-right">Totale</th></tr></thead>
            <tbody>
              {po.lines.map((l) => (
                <tr key={l.id} className="border-b border-line last:border-0">
                  <td className="px-3 py-2">{l.description}<span className="ml-1.5 text-xs text-muted">{l.itemType === 'medicine' ? '· farmaco' : ''}</span></td>
                  <td className="px-3 py-2 text-right tabular">{l.qty}</td>
                  <td className="px-3 py-2 text-right tabular">{l.receivedQty}</td>
                  <td className="px-3 py-2 text-right tabular">{formatEUR(l.unitPrice)}</td>
                  <td className="px-3 py-2 text-right tabular">{formatEUR(l.qty * l.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t border-line bg-canvas/50"><td colSpan={4} className="px-3 py-2 text-right font-medium">Totale (IVA esclusa)</td><td className="px-3 py-2 text-right font-semibold tabular">{formatEUR(total)}</td></tr></tfoot>
          </table>
        </div>
        {po.notes && <p className="text-[13px]"><span className="text-muted">Note: </span>{po.notes}</p>}
        <div>
          <p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">Cronologia</p>
          <ol className="space-y-2 border-l border-line pl-4">
            {po.history.map((h, i) => <li key={i} className="text-[13px]"><StatusBadge def={poStatus[h.status]} /> <span className="text-xs text-muted">{formatDateTime(h.at)} · {fullName(sMap.get(h.by))}{h.note ? ` · ${h.note}` : ''}</span></li>)}
          </ol>
        </div>
      </div>
      <ReceiveModal po={receiving ? po : null} onClose={() => setReceiving(false)} />
    </SlideOver>
  )
}

function ReceiveModal({ po, onClose }: { po: PurchaseOrder | null; onClose: () => void }) {
  const toast = useToast()
  const [qty, setQty] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (po) setQty(Object.fromEntries(po.lines.map((l) => [l.id, l.qty - l.receivedQty]))) }, [po])
  if (!po) return null
  const submit = async () => {
    setBusy(true)
    try { await receivePurchaseOrder(po.id, qty); toast.success('Merce ricevuta', 'Le giacenze sono state aggiornate con movimenti di carico.'); onClose() } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Registra ricevimento merce" description={po.code} size="lg"
      footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>Carica a magazzino</Button></>}>
      <div className="space-y-3">
        {po.lines.map((l) => {
          const rest = l.qty - l.receivedQty
          return (
            <div key={l.id} className="flex items-center gap-3 rounded-lg border border-line p-3">
              <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium">{l.description}</p><p className="text-xs text-muted">Ordinati {l.qty} · già ricevuti {l.receivedQty}</p></div>
              <Input aria-label={`Quantità ricevuta ${l.description}`} type="number" min={0} max={rest} disabled={rest <= 0} value={qty[l.id] ?? 0} onChange={(e) => setQty({ ...qty, [l.id]: Math.max(0, Math.min(rest, Number(e.target.value))) })} className="w-24" />
            </div>
          )
        })}
        <Callout>Per ogni riga viene registrato un movimento di carico con riferimento all’ordine.</Callout>
      </div>
    </Modal>
  )
}

type LineDraft = { key: string; itemType: StockItemType; itemId: string; description: string; qty: number; unitPrice: number }

function OrderForm({ po, onClose, onSaved }: { po: PurchaseOrder | 'new' | null; onClose: () => void; onSaved: (po: PurchaseOrder) => void }) {
  const toast = useToast()
  const suppliers = useDB((s) => s.suppliers).filter((s) => s.active)
  const inventory = useDB((s) => s.inventory).filter((i) => !i.archived)
  const medicines = useDB((s) => s.medicines).filter((i) => !i.archived)
  const [supplierId, setSupplierId] = useState('')
  const [expectedAt, setExpectedAt] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([])
  const [busy, setBusy] = useState<null | 'draft' | 'submit'>(null)
  useEffect(() => {
    if (!po) return
    if (po === 'new') { setSupplierId(''); setExpectedAt(''); setNotes(''); setLines([]) }
    else { setSupplierId(po.supplierId); setExpectedAt(po.expectedAt ?? ''); setNotes(po.notes); setLines(po.lines.map((l) => ({ ...l, key: l.id }))) }
  }, [po])
  const options = useMemo(() => [
    ...inventory.map((i) => ({ value: `inventory:${i.id}`, label: i.name, description: `Magazzino · giacenza ${i.quantity} ${i.unit}${i.supplierId === supplierId ? ' · fornitore abituale' : ''}` })),
    ...medicines.map((m) => ({ value: `medicine:${m.id}`, label: `${m.name} ${m.strength}`, description: `Farmaco · giacenza ${m.quantity} ${m.unit}${m.supplierId === supplierId ? ' · fornitore abituale' : ''}` })),
  ].sort((a, b) => Number(b.description.includes('abituale')) - Number(a.description.includes('abituale'))), [inventory, medicines, supplierId])
  const suggest = () => {
    const low = [
      ...inventory.filter((i) => i.supplierId === supplierId && i.quantity <= i.minStock).map((i) => ({ key: i.id, itemType: 'inventory' as const, itemId: i.id, description: i.name, qty: Math.max(1, i.minStock * 2 - i.quantity), unitPrice: i.unitCost })),
      ...medicines.filter((m) => m.supplierId === supplierId && m.quantity <= m.minStock).map((m) => ({ key: m.id, itemType: 'medicine' as const, itemId: m.id, description: `${m.name} ${m.strength}`, qty: Math.max(1, m.minStock * 2 - m.quantity), unitPrice: m.unitCost })),
    ].filter((l) => !lines.some((x) => x.itemId === l.itemId))
    if (!low.length) return toast.info('Nessun articolo sotto scorta', 'Per questo fornitore non ci sono articoli da riordinare.')
    setLines([...lines, ...low]); toast.success(`${low.length} articoli aggiunti`, 'Quantità calcolate per tornare al doppio della scorta minima: verificale prima di inviare.')
  }
  const total = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0)
  const save = async (submit: boolean) => {
    if (!supplierId) return toast.error('Seleziona un fornitore')
    if (!lines.length) return toast.error('Aggiungi almeno un articolo')
    setBusy(submit ? 'submit' : 'draft')
    try {
      const saved = await savePurchaseOrder({ id: po !== 'new' ? po?.id : undefined, supplierId, expectedAt: expectedAt || undefined, notes, submit, lines: lines.map(({ key: _k, ...l }) => l) })
      toast.success(submit ? 'Ordine inviato per approvazione' : 'Bozza salvata', saved.code); onClose(); onSaved(saved)
    } catch (e) { toast.fromError(e) } finally { setBusy(null) }
  }
  return (
    <SlideOver open={!!po} onClose={onClose} width="lg" title={po === 'new' ? 'Nuovo ordine di acquisto' : `Modifica ${po ? (po as PurchaseOrder).code : ''}`}
      footer={<><span className="mr-auto text-[13px]">Totale <span className="font-semibold tabular">{formatEUR(total)}</span></span><Button onClick={onClose}>Annulla</Button><Button loading={busy === 'draft'} onClick={() => save(false)}>Salva bozza</Button><Button variant="primary" loading={busy === 'submit'} onClick={() => save(true)}>Invia per approvazione</Button></>}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <Field label="Fornitore" required>{(p) => <Select {...p} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}><option value="">Seleziona…</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}</Field>
          <Field label="Consegna prevista">{(p) => <Input {...p} type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />}</Field>
        </div>
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="text-[13px] font-semibold">Articoli</p>
            {supplierId && <Button size="sm" variant="ghost" className="ml-auto" onClick={suggest}>Aggiungi articoli sotto scorta</Button>}
          </div>
          <div className="space-y-2">
            {lines.map((l) => (
              <div key={l.key} className="flex flex-wrap items-center gap-2 rounded-lg border border-line p-2.5">
                <p className="min-w-0 flex-1 basis-48 truncate text-[13px]">{l.description}</p>
                <Input aria-label="Quantità" type="number" min={1} value={l.qty} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, qty: Number(e.target.value) } : x)))} className="w-20" />
                <Input aria-label="Prezzo unitario" type="number" min={0} step={0.01} value={l.unitPrice} onChange={(e) => setLines(lines.map((x) => (x.key === l.key ? { ...x, unitPrice: Number(e.target.value) } : x)))} className="w-24" />
                <span className="w-20 text-right text-[13px] tabular">{formatEUR(l.qty * l.unitPrice)}</span>
                <IconButton size="sm" label={`Rimuovi ${l.description}`} onClick={() => setLines(lines.filter((x) => x.key !== l.key))}><Trash2 className="size-4" /></IconButton>
              </div>
            ))}
            <Combobox value="" onChange={(v) => {
              if (!v) return
              const [type, itemId] = v.split(':') as [StockItemType, string]
              if (lines.some((l) => l.itemId === itemId)) return toast.info('Articolo già presente nell’ordine')
              const it = type === 'inventory' ? inventory.find((i) => i.id === itemId)! : medicines.find((m) => m.id === itemId)!
              setLines([...lines, { key: itemId, itemType: type, itemId, description: type === 'medicine' ? `${it.name} ${(it as { strength: string }).strength}` : it.name, qty: Math.max(1, it.minStock), unitPrice: it.unitCost }])
            }} options={options} placeholder="Aggiungi articolo o farmaco…" />
          </div>
        </div>
        <Field label="Note">{(p) => <Textarea {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
      </div>
    </SlideOver>
  )
}
