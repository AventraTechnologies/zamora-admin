import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { AlertTriangle, Archive, ArchiveRestore, CalendarX2, Pencil, Pill, Plus, Wallet } from 'lucide-react'
import type { Medicine, MovementType } from '@/types'
import type { StockStatus } from '@/lib/labels'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { StatCard } from '@/components/common/StatCard'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { SlideOver } from '@/components/ui/Overlay'
import { Field, Input, Select } from '@/components/ui/Form'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { MovementActions, MovementHistory, MovementModal, StockBar, StockFlags } from '@/components/stock/StockWidgets'
import { stockFlags } from '@/services/derived'
import { saveMedicine, setArchived } from '@/services/operations'
import { diffDays, toISODate } from '@/utils/date'
import { formatDate, formatEUR } from '@/utils/format'
import { cn } from '@/utils/cn'

type Row = Medicine & { flags: StockStatus[]; supplierName: string; days: number }
const col = createColumnHelper<Row>()

export default function MedicinesPage() {
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const meds = useDB((s) => s.medicines)
  const suppliers = useDB((s) => s.suppliers)
  const warnDays = useDB((s) => s.settings.inventory.expiryWarningDays)
  const today = toISODate(new Date())
  const [q, setQ] = useState('')
  const [status, setStatus] = useState(params.get('status') ?? 'all')
  const [showArchived, setShowArchived] = useState(false)
  const [form, setForm] = useState<Medicine | 'new' | null>(null)
  const [mv, setMv] = useState<{ item: Medicine; type: MovementType } | null>(null)
  const openId = params.get('open')
  useEffect(() => { if (params.get('new') === '1') { if (can('medicines.manage')) setForm('new'); params.delete('new'); setParams(params, { replace: true }) } }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  const all = useMemo<Row[]>(() => meds.map((m) => ({ ...m, flags: stockFlags(m.quantity, m.minStock, m.expiry, warnDays, today), supplierName: suppliers.find((s) => s.id === m.supplierId)?.name ?? '—', days: diffDays(m.expiry, today) })), [meds, suppliers, warnDays, today])
  const active = all.filter((m) => !m.archived)
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return all.filter((m) => m.archived === showArchived
      && (status === 'all' || (status === 'expiring' ? m.flags.some((f) => f === 'expiring' || f === 'expired') : status === 'low' ? m.flags.some((f) => f === 'low' || f === 'out') : !m.flags.length))
      && (!t || `${m.code} ${m.name} ${m.activeIngredient} ${m.brand} ${m.batch}`.toLowerCase().includes(t)))
  }, [all, q, status, showArchived])

  const columns = useMemo(() => [
    col.accessor('name', { header: 'Farmaco', cell: ({ row: { original: m } }) => <div className="max-w-[280px]"><p className="truncate font-medium text-ink">{m.name} <span className="font-normal text-muted">{m.strength}</span></p><p className="truncate text-xs text-muted">{m.activeIngredient} · {m.form}</p></div> }),
    col.accessor('brand', { header: 'Produttore', cell: (c) => <span className="whitespace-nowrap text-muted">{c.getValue()}</span> }),
    col.accessor('quantity', { header: 'Giacenza', cell: ({ row: { original: m } }) => <StockBar item={m} /> }),
    col.accessor('batch', { header: 'Lotto', cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> }),
    col.accessor('expiry', { header: 'Scadenza', cell: ({ row: { original: m } }) => <div><p className={cn('tabular', m.days < 0 ? 'font-medium text-danger' : m.days <= warnDays ? 'font-medium text-warning-700' : '')}>{formatDate(m.expiry)}</p><p className="text-[11px] text-muted">{m.days < 0 ? `scaduto da ${-m.days} gg` : `tra ${m.days} gg`}</p></div> }),
    col.accessor('storage', { header: 'Conservazione', cell: (c) => <span className="block max-w-[160px] truncate text-muted">{c.getValue()}</span> }),
    col.accessor('flags', { header: 'Stato', enableSorting: false, cell: ({ row: { original: m } }) => <StockFlags item={m} warnDays={warnDays} /> }),
  ], [warnDays])

  const setOpen = (id: string | null) => { if (id) params.set('open', id); else params.delete('open'); setParams(params, { replace: !id }) }
  const open = meds.find((m) => m.id === openId)

  return (
    <div>
      <PageHeader title="Farmaci e forniture" description="Farmaci e anestetici in uso nello studio, con lotti e scadenze"
        actions={can('medicines.manage') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm('new')}>Nuovo farmaco</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<Pill />} label="Farmaci in uso" value={String(active.length)} footnote="referenze attive" />
        <StatCard icon={<Wallet />} label="Valore scorte" value={formatEUR(active.reduce((a, m) => a + m.quantity * m.unitCost, 0))} footnote="a costo d’acquisto" />
        <StatCard icon={<CalendarX2 />} label="In scadenza o scaduti" value={String(active.filter((m) => m.flags.some((f) => f === 'expiring' || f === 'expired')).length)} footnote={`entro ${warnDays} giorni`} />
        <StatCard icon={<AlertTriangle />} label="Sotto scorta" value={String(active.filter((m) => m.flags.some((f) => f === 'low' || f === 'out')).length)} footnote="da riordinare" />
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <SearchInput value={q} onChange={setQ} placeholder="Cerca farmaco, principio attivo, lotto…" />
          <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Tutti' }, { value: 'expiring', label: 'In scadenza / scaduti' }, { value: 'low', label: 'Sotto scorta' }, { value: 'ok', label: 'Disponibili' }]} />
          <Button size="sm" variant={showArchived ? 'teal' : 'ghost'} aria-pressed={showArchived} icon={<Archive className="size-3.5" />} onClick={() => setShowArchived((v) => !v)}>Archiviati</Button>
        </div>
        <DataTable data={rows} columns={columns} resetKey={`${q}|${status}|${showArchived}`} initialSort={[{ id: 'expiry', desc: false }]} minWidth={1000} onRowClick={(m) => setOpen(m.id)}
          mobileCard={(m) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{m.name} {m.strength}</p><p className="text-xs text-muted">Lotto {m.batch} · scad. {formatDate(m.expiry)}</p><div className="mt-1"><StockFlags item={m} warnDays={warnDays} /></div></div><StockBar item={m} /></div>}
          empty={<EmptyState icon={<Pill className="size-5" />} title="Nessun farmaco" />} />
      </Card>
      <MedicineDetail med={open} onClose={() => setOpen(null)} onEdit={setForm} onMove={(item, type) => setMv({ item, type })} />
      <MedicineForm med={form} onClose={() => setForm(null)} />
      <MovementModal itemType="medicine" item={mv?.item ?? null} initialType={mv?.type} onClose={() => setMv(null)} />
    </div>
  )
}

function MedicineDetail({ med, onClose, onEdit, onMove }: { med?: Medicine; onClose: () => void; onEdit: (m: Medicine) => void; onMove: (m: Medicine, t: MovementType) => void }) {
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const suppliers = useDB((s) => s.suppliers)
  const warnDays = useDB((s) => s.settings.inventory.expiryWarningDays)
  if (!med) return <SlideOver open={false} onClose={onClose} title="">{null}</SlideOver>
  const archive = async () => {
    if (!med.archived) { const r = await confirm({ title: `Archiviare “${med.name}”?`, description: 'Il farmaco non sarà più selezionabile; lo storico resta disponibile.', confirmLabel: 'Archivia farmaco' }); if (!r.ok) return }
    try { await setArchived('medicine', med.id, !med.archived); toast.success(med.archived ? 'Farmaco ripristinato' : 'Farmaco archiviato'); onClose() } catch (e) { toast.fromError(e) }
  }
  return (
    <SlideOver open onClose={onClose} width="md" title={`${med.name} ${med.strength}`} description={`${med.code} · ${med.activeIngredient}`}
      footer={can('medicines.manage') ? <div className="flex w-full gap-2"><Button variant="ghost" icon={med.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} onClick={archive}>{med.archived ? 'Ripristina' : 'Archivia'}</Button><Button className="ml-auto" icon={<Pencil className="size-4" />} onClick={() => onEdit(med)}>Modifica dati</Button></div> : undefined}>
      <div className="space-y-6">
        <div className="flex items-center justify-between rounded-xl border border-line p-4"><StockBar item={med} /><StockFlags item={med} warnDays={warnDays} /></div>
        {can('medicines.manage') && !med.archived && <MovementActions onPick={(t) => onMove(med, t)} />}
        <dl className="grid grid-cols-2 gap-4 text-[13px]">
          <div><dt className="text-xs text-muted">Forma</dt><dd>{med.form}</dd></div>
          <div><dt className="text-xs text-muted">Produttore</dt><dd>{med.brand}</dd></div>
          <div><dt className="text-xs text-muted">Lotto</dt><dd className="font-mono text-xs">{med.batch}</dd></div>
          <div><dt className="text-xs text-muted">Scadenza</dt><dd>{formatDate(med.expiry)}</dd></div>
          <div><dt className="text-xs text-muted">Conservazione</dt><dd>{med.storage}</dd></div>
          <div><dt className="text-xs text-muted">Fornitore</dt><dd>{suppliers.find((s) => s.id === med.supplierId)?.name ?? '—'}</dd></div>
          <div><dt className="text-xs text-muted">Costo unitario</dt><dd className="tabular">{formatEUR(med.unitCost)}</dd></div>
        </dl>
        <div><p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">Storico movimenti</p><MovementHistory itemType="medicine" itemId={med.id} /></div>
      </div>
    </SlideOver>
  )
}

function MedicineForm({ med, onClose }: { med: Medicine | 'new' | null; onClose: () => void }) {
  const toast = useToast()
  const suppliers = useDB((s) => s.suppliers).filter((s) => s.active)
  const blank = { name: '', activeIngredient: '', brand: '', form: '', strength: '', quantity: 0, unit: 'conf.', minStock: 5, batch: '', expiry: '', supplierId: '', storage: 'Temperatura ambiente', unitCost: 0 }
  const [f, setF] = useState(blank)
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const isNew = med === 'new'
  useEffect(() => { if (!med) return; setErr({}); setF(med === 'new' ? blank : { ...med, supplierId: med.supplierId ?? '' }) }, [med]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof f, v: string | number) => { setF({ ...f, [k]: v }); setErr((e) => ({ ...e, [k]: '' })) }
  const submit = async () => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Inserisci il nome'
    if (!f.activeIngredient.trim()) e.activeIngredient = 'Inserisci il principio attivo'
    if (!f.batch.trim()) e.batch = 'Indica il lotto'
    if (!f.expiry) e.expiry = 'Indica la scadenza'
    setErr(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      const { name, activeIngredient, brand, form, strength, quantity, unit, minStock, batch, expiry, supplierId, storage, unitCost } = f
      await saveMedicine({ name, activeIngredient, brand, form, strength, quantity, unit, minStock, batch, expiry, storage, unitCost, supplierId: supplierId || undefined, id: isNew ? undefined : (med as Medicine).id })
      toast.success(isNew ? 'Farmaco aggiunto' : 'Farmaco aggiornato', f.name); onClose()
    } catch (x) { toast.fromError(x) } finally { setBusy(false) }
  }
  return (
    <SlideOver open={!!med} onClose={onClose} title={isNew ? 'Nuovo farmaco' : 'Modifica farmaco'} footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>{isNew ? 'Aggiungi farmaco' : 'Salva modifiche'}</Button></>}>
      <div className="space-y-4">
        <Callout>Anagrafica di magazzino: posologie e indicazioni terapeutiche non vengono memorizzate né suggerite.</Callout>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nome commerciale" required error={err.name} className="col-span-2">{(p) => <Input {...p} value={f.name} onChange={(e) => set('name', e.target.value)} />}</Field>
          <Field label="Principio attivo" required error={err.activeIngredient}>{(p) => <Input {...p} value={f.activeIngredient} onChange={(e) => set('activeIngredient', e.target.value)} />}</Field>
          <Field label="Produttore">{(p) => <Input {...p} value={f.brand} onChange={(e) => set('brand', e.target.value)} />}</Field>
          <Field label="Forma farmaceutica">{(p) => <Input {...p} value={f.form} onChange={(e) => set('form', e.target.value)} placeholder="compresse, tubofiala…" />}</Field>
          <Field label="Concentrazione">{(p) => <Input {...p} value={f.strength} onChange={(e) => set('strength', e.target.value)} placeholder="es. 600 mg" />}</Field>
          <Field label="Lotto" required error={err.batch}>{(p) => <Input {...p} value={f.batch} onChange={(e) => set('batch', e.target.value)} />}</Field>
          <Field label="Scadenza" required error={err.expiry}>{(p) => <Input {...p} type="date" value={f.expiry} onChange={(e) => set('expiry', e.target.value)} />}</Field>
          {isNew ? <Field label="Quantità iniziale" hint="Registrata come carico">{(p) => <Input {...p} type="number" min={0} value={f.quantity} onChange={(e) => set('quantity', Number(e.target.value))} />}</Field>
            : <Field label="Giacenza" hint="Si modifica solo con un movimento">{(p) => <Input {...p} disabled value={`${f.quantity} ${f.unit}`} />}</Field>}
          <Field label="Unità">{(p) => <Input {...p} value={f.unit} onChange={(e) => set('unit', e.target.value)} />}</Field>
          <Field label="Scorta minima">{(p) => <Input {...p} type="number" min={0} value={f.minStock} onChange={(e) => set('minStock', Number(e.target.value))} />}</Field>
          <Field label="Costo unitario (€)">{(p) => <Input {...p} type="number" min={0} step={0.01} value={f.unitCost} onChange={(e) => set('unitCost', Number(e.target.value))} />}</Field>
          <Field label="Conservazione" className="col-span-2">{(p) => <Input {...p} value={f.storage} onChange={(e) => set('storage', e.target.value)} />}</Field>
          <Field label="Fornitore" className="col-span-2">{(p) => <Select {...p} value={f.supplierId} onChange={(e) => set('supplierId', e.target.value)}><option value="">—</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}</Field>
        </div>
      </div>
    </SlideOver>
  )
}
