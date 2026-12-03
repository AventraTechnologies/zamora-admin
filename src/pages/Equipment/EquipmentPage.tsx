import { useEffect, useMemo, useState } from 'react'
import { createColumnHelper } from '@tanstack/react-table'
import { CalendarClock, Plus, Wrench } from 'lucide-react'
import type { Equipment, EquipmentStatus } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { StatCard } from '@/components/common/StatCard'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Feedback'
import { Modal, SlideOver } from '@/components/ui/Overlay'
import { Field, Input, Select, Textarea } from '@/components/ui/Form'
import { useToast } from '@/components/ui/Toast'
import { equipmentStatus } from '@/lib/labels'
import { logMaintenance, saveEquipment } from '@/services/operations'
import { addMonths, diffDays, toISODate } from '@/utils/date'
import { formatDate, formatEUR } from '@/utils/format'
import { cn } from '@/utils/cn'

type Row = Equipment & { roomName: string; dueIn: number | null }
const col = createColumnHelper<Row>()

export default function EquipmentPage() {
  const can = useCan()
  const equipment = useDB((s) => s.equipment)
  const rooms = useDB((s) => s.rooms)
  const today = toISODate(new Date())
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [edit, setEdit] = useState<Equipment | 'new' | null>(null)
  const [maint, setMaint] = useState<Equipment | null>(null)
  const all = useMemo<Row[]>(() => equipment.map((e) => ({ ...e, roomName: rooms.find((r) => r.id === e.roomId)?.name ?? 'Magazzino', dueIn: e.nextMaintenance ? diffDays(e.nextMaintenance, today) : null })), [equipment, rooms, today])
  const rows = all.filter((e) => (status === 'all' || (status === 'due' ? e.dueIn != null && e.dueIn <= 30 : e.status === status)) && (!q.trim() || `${e.name} ${e.model} ${e.serial} ${e.code}`.toLowerCase().includes(q.trim().toLowerCase())))
  const columns = useMemo(() => [
    col.accessor('name', { header: 'Attrezzatura', cell: ({ row: { original: e } }) => <div><p className="font-medium text-ink">{e.name}</p><p className="text-xs text-muted">{e.model} · S/N {e.serial}</p></div> }),
    col.accessor('roomName', { header: 'Ubicazione', cell: (c) => <span className="whitespace-nowrap">{c.getValue()}</span> }),
    col.accessor('purchaseDate', { header: 'Acquisto', cell: (c) => <span className="tabular text-muted">{formatDate(c.getValue())}</span> }),
    col.accessor('lastMaintenance', { header: 'Ultima manutenzione', cell: (c) => <span className="tabular">{c.getValue() ? formatDate(c.getValue()!) : '—'}</span> }),
    col.accessor('dueIn', { header: 'Prossima', cell: ({ row: { original: e } }) => e.nextMaintenance ? <div><p className={cn('tabular', e.dueIn! < 0 ? 'font-medium text-danger' : e.dueIn! <= 30 ? 'font-medium text-warning-700' : '')}>{formatDate(e.nextMaintenance)}</p><p className="text-[11px] text-muted">{e.dueIn! < 0 ? `scaduta da ${-e.dueIn!} gg` : `tra ${e.dueIn} gg`}</p></div> : <span className="text-subtle">—</span> }),
    col.accessor('value', { header: 'Valore', meta: { align: 'right' }, cell: (c) => <span className="tabular">{formatEUR(c.getValue())}</span> }),
    col.accessor('status', { header: 'Stato', cell: (c) => <StatusBadge def={equipmentStatus[c.getValue()]} /> }),
    col.display({ id: 'a', header: '', cell: ({ row: { original: e } }) => can('equipment.manage') ? <Button size="sm" variant="ghost" icon={<Wrench className="size-3.5" />} onClick={(ev) => { ev.stopPropagation(); setMaint(e) }}>Manutenzione</Button> : null }),
  ], [can])
  return (
    <div>
      <PageHeader title="Attrezzature" description="Apparecchiature dello studio e scadenze di manutenzione"
        actions={can('equipment.manage') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEdit('new')}>Nuova attrezzatura</Button>} />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<Wrench />} label="Attrezzature" value={String(all.length)} footnote={`${all.filter((e) => e.status === 'operational').length} operative`} />
        <StatCard icon={<CalendarClock />} label="Manutenzioni entro 30 gg" value={String(all.filter((e) => e.dueIn != null && e.dueIn >= 0 && e.dueIn <= 30).length)} footnote="da programmare" />
        <StatCard icon={<CalendarClock />} label="Manutenzioni scadute" value={String(all.filter((e) => e.dueIn != null && e.dueIn < 0).length)} footnote="da eseguire" />
        <StatCard icon={<Wrench />} label="Valore attrezzature" value={formatEUR(all.reduce((a, e) => a + e.value, 0))} footnote="valore d’acquisto" />
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <SearchInput value={q} onChange={setQ} placeholder="Cerca attrezzatura, modello, seriale…" />
          <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Tutte' }, { value: 'due', label: 'Manutenzione entro 30 gg' }, ...(Object.keys(equipmentStatus) as EquipmentStatus[]).map((s) => ({ value: s, label: equipmentStatus[s].label }))]} />
        </div>
        <DataTable data={rows} columns={columns} resetKey={`${q}|${status}`} initialSort={[{ id: 'dueIn', desc: false }]} minWidth={1000} onRowClick={(e) => setEdit(e)}
          mobileCard={(e) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{e.name}</p><p className="text-xs text-muted">{e.roomName} · prossima {e.nextMaintenance ? formatDate(e.nextMaintenance) : '—'}</p></div><StatusBadge def={equipmentStatus[e.status]} /></div>}
          empty={<EmptyState icon={<Wrench className="size-5" />} title="Nessuna attrezzatura" />} />
      </Card>
      <EquipmentForm eq={edit} onClose={() => setEdit(null)} readOnly={!can('equipment.manage')} />
      <MaintenanceModal eq={maint} onClose={() => setMaint(null)} />
    </div>
  )
}

function EquipmentForm({ eq, onClose, readOnly }: { eq: Equipment | 'new' | null; onClose: () => void; readOnly: boolean }) {
  const toast = useToast()
  const rooms = useDB((s) => s.rooms)
  const blank = { name: '', model: '', serial: '', roomId: '', purchaseDate: toISODate(new Date()), lastMaintenance: '', nextMaintenance: '', status: 'operational' as EquipmentStatus, value: 0, notes: '' }
  const [f, setF] = useState(blank)
  const [busy, setBusy] = useState(false)
  const isNew = eq === 'new'
  useEffect(() => { if (eq) setF(eq === 'new' ? blank : { ...eq, roomId: eq.roomId ?? '', lastMaintenance: eq.lastMaintenance ?? '', nextMaintenance: eq.nextMaintenance ?? '' }) }, [eq]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof f, v: string | number) => setF({ ...f, [k]: v })
  const submit = async () => {
    if (!f.name.trim()) return toast.error('Inserisci il nome dell’attrezzatura')
    setBusy(true)
    try { const { name, model, serial, roomId, purchaseDate, lastMaintenance, nextMaintenance, status, value, notes } = f; await saveEquipment({ name, model, serial, purchaseDate, status, value, notes, roomId: roomId || undefined, lastMaintenance: lastMaintenance || undefined, nextMaintenance: nextMaintenance || undefined, id: isNew ? undefined : (eq as Equipment).id }); toast.success(isNew ? 'Attrezzatura aggiunta' : 'Attrezzatura aggiornata'); onClose() } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <SlideOver open={!!eq} onClose={onClose} title={isNew ? 'Nuova attrezzatura' : f.name} description={!isNew && eq ? (eq as Equipment).code : undefined}
      footer={readOnly ? <Button onClick={onClose}>Chiudi</Button> : <><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>{isNew ? 'Aggiungi' : 'Salva modifiche'}</Button></>}>
      <fieldset disabled={readOnly} className="space-y-4">
        <Field label="Nome" required>{(p) => <Input {...p} value={f.name} onChange={(e) => set('name', e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Modello">{(p) => <Input {...p} value={f.model} onChange={(e) => set('model', e.target.value)} />}</Field>
          <Field label="Numero di serie">{(p) => <Input {...p} value={f.serial} onChange={(e) => set('serial', e.target.value)} />}</Field>
          <Field label="Sala">{(p) => <Select {...p} value={f.roomId} onChange={(e) => set('roomId', e.target.value)}><option value="">Magazzino</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>}</Field>
          <Field label="Stato">{(p) => <Select {...p} value={f.status} onChange={(e) => set('status', e.target.value)}>{(Object.keys(equipmentStatus) as EquipmentStatus[]).map((s) => <option key={s} value={s}>{equipmentStatus[s].label}</option>)}</Select>}</Field>
          <Field label="Data di acquisto">{(p) => <Input {...p} type="date" value={f.purchaseDate} onChange={(e) => set('purchaseDate', e.target.value)} />}</Field>
          <Field label="Valore (€)">{(p) => <Input {...p} type="number" min={0} value={f.value} onChange={(e) => set('value', Number(e.target.value))} />}</Field>
          <Field label="Ultima manutenzione">{(p) => <Input {...p} type="date" value={f.lastMaintenance} onChange={(e) => set('lastMaintenance', e.target.value)} />}</Field>
          <Field label="Prossima manutenzione">{(p) => <Input {...p} type="date" value={f.nextMaintenance} onChange={(e) => set('nextMaintenance', e.target.value)} />}</Field>
        </div>
        <Field label="Note e registro interventi">{(p) => <Textarea {...p} rows={5} value={f.notes} onChange={(e) => set('notes', e.target.value)} />}</Field>
      </fieldset>
    </SlideOver>
  )
}

function MaintenanceModal({ eq, onClose }: { eq: Equipment | null; onClose: () => void }) {
  const toast = useToast()
  const today = toISODate(new Date())
  const [date, setDate] = useState(today)
  const [next, setNext] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (eq) { setDate(today); setNext(toISODate(addMonths(new Date(), 12))); setNote('') } }, [eq]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!eq) return null
  const submit = async () => {
    if (!note.trim()) return toast.error('Descrivi l’intervento eseguito')
    setBusy(true)
    try { await logMaintenance(eq.id, date, next, note); toast.success('Manutenzione registrata', eq.name); onClose() } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Registra manutenzione" description={`${eq.name} · ${eq.model}`} footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>Registra intervento</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Data intervento" required>{(p) => <Input {...p} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
          <Field label="Prossima manutenzione">{(p) => <Input {...p} type="date" min={date} value={next} onChange={(e) => setNext(e.target.value)} />}</Field>
        </div>
        <Field label="Intervento eseguito" required>{(p) => <Textarea {...p} data-autofocus rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="es. Verifica annuale, sostituzione guarnizioni, test di sterilizzazione" />}</Field>
      </div>
    </Modal>
  )
}
