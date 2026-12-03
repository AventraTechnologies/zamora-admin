import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { Ban, CheckCheck, FileSignature, MoreHorizontal, Pencil, Pill, Plus, Printer, Trash2 } from 'lucide-react'
import type { Prescription, PrescriptionItem, PrescriptionStatus } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useDentists, usePatientMap, useStaffMap, useVisiblePatientIdSet, useVisiblePatients } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { Card } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { SlideOver } from '@/components/ui/Overlay'
import { Field, Input, Textarea } from '@/components/ui/Form'
import { Combobox } from '@/components/ui/Combobox'
import { Avatar } from '@/components/ui/Avatar'
import { Menu } from '@/components/ui/Menu'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { prescriptionStatus } from '@/lib/labels'
import { fullName } from '@/services/derived'
import { myStaffId, savePrescription, setPrescriptionStatus } from '@/services/clinic'
import { toISODate } from '@/utils/date'
import { formatDate } from '@/utils/format'

type Row = Prescription & { patientName: string; dentistName: string; summary: string }
const col = createColumnHelper<Row>()

export default function PrescriptionsPage() {
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const navigate = useNavigate()
  const toast = useToast()
  const confirm = useConfirm()
  const all = useDB((s) => s.prescriptions)
  const visible = useVisiblePatientIdSet()
  const pMap = usePatientMap()
  const sMap = useStaffMap()
  const dentists = useDentists()
  const me = myStaffId()
  const amPrescriber = can('prescriptions.manage') && dentists.some((d) => d.id === me)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [dentist, setDentist] = useState('all')
  const [form, setForm] = useState<{ rx?: Prescription; patientId?: string } | null>(null)

  useEffect(() => {
    if (params.get('new') === '1') {
      if (amPrescriber) setForm({ patientId: params.get('patient') ?? undefined })
      else toast.info('Prescrizione non disponibile', 'Solo un odontoiatra con il permesso di prescrivere può redigere una prescrizione.')
      params.delete('new'); params.delete('patient'); setParams(params, { replace: true })
    }
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo<Row[]>(() => {
    const t = q.trim().toLowerCase()
    return all
      .filter((r) => visible.has(r.patientId) && (status === 'all' || r.status === status) && (dentist === 'all' || r.dentistId === dentist))
      .map((r) => ({ ...r, patientName: fullName(pMap.get(r.patientId)), dentistName: fullName(sMap.get(r.dentistId), true), summary: r.items.map((i) => i.medicineName).join(', ') }))
      .filter((r) => !t || `${r.code} ${r.patientName} ${r.summary}`.toLowerCase().includes(t))
  }, [all, visible, status, dentist, q, pMap, sMap])

  const act = async (r: Prescription, s: 'completed' | 'cancelled') => {
    if (s === 'cancelled') {
      const c = await confirm({ title: `Annullare la prescrizione ${r.code}?`, description: 'La prescrizione resterà nello storico del paziente come annullata.', confirmLabel: 'Annulla prescrizione' })
      if (!c.ok) return
    }
    try { await setPrescriptionStatus(r.id, s); toast.success(s === 'completed' ? 'Prescrizione conclusa' : 'Prescrizione annullata') } catch (e) { toast.fromError(e) }
  }

  const columns = useMemo(() => [
    col.accessor('code', { header: 'Codice', cell: (c) => <span className="font-mono text-xs whitespace-nowrap text-muted">{c.getValue()}</span> }),
    col.accessor('date', { header: 'Data', cell: (c) => <span className="tabular">{formatDate(c.getValue())}</span> }),
    col.accessor('patientName', { header: 'Paziente', cell: ({ row: { original: r } }) => <Link to={`/patients/${r.patientId}?tab=prescriptions`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink hover:underline">{r.patientName}</Link> }),
    col.accessor('summary', { header: 'Farmaci', cell: (c) => <span className="block max-w-[320px] truncate">{c.getValue()}</span> }),
    col.accessor('dentistName', { header: 'Prescrittore', cell: (c) => <span className="whitespace-nowrap">{c.getValue()}</span> }),
    col.accessor('status', { header: 'Stato', cell: (c) => <StatusBadge def={prescriptionStatus[c.getValue()]} /> }),
    col.display({
      id: 'actions', header: '',
      cell: ({ row: { original: r } }) => {
        const mine = r.dentistId === me
        return (
          <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
            <Menu
              trigger={(t) => <IconButton {...t} size="sm" label={`Azioni ${r.code}`}><MoreHorizontal className="size-4" /></IconButton>}
              items={[
                { label: 'Stampa / PDF', icon: <Printer />, onSelect: () => navigate(`/prescriptions/${r.id}/print`) },
                ...(r.status === 'draft' && mine && amPrescriber ? [{ label: 'Modifica bozza', icon: <Pencil />, onSelect: () => setForm({ rx: r }) }] : []),
                ...(r.status === 'active' && amPrescriber && (mine || can('roles.manage')) ? [{ label: 'Segna conclusa', icon: <CheckCheck />, onSelect: () => act(r, 'completed') }] : []),
                ...(['draft', 'active'].includes(r.status) && amPrescriber && (mine || can('roles.manage')) ? [{ type: 'separator' as const }, { label: 'Annulla prescrizione', icon: <Ban />, danger: true, onSelect: () => act(r, 'cancelled') }] : []),
              ]}
            />
          </div>
        )
      },
    }),
  ], [me, amPrescriber, can, navigate]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <PageHeader
        title="Prescrizioni"
        description="Prescrizioni redatte e firmate dal medico · nessun dosaggio viene suggerito automaticamente"
        actions={amPrescriber && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setForm({})}>Nuova prescrizione</Button>}
      />
      {can('prescriptions.manage') && !amPrescriber && <Callout className="mb-4">Il tuo profilo non è un medico prescrittore: puoi consultare le prescrizioni ma non redigerle.</Callout>}
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <SearchInput value={q} onChange={setQ} placeholder="Cerca paziente, farmaco, codice…" />
          <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Tutti gli stati' }, ...(Object.keys(prescriptionStatus) as PrescriptionStatus[]).map((s) => ({ value: s, label: prescriptionStatus[s].label }))]} />
          <FilterSelect label="Prescrittore" value={dentist} onChange={setDentist} options={[{ value: 'all', label: 'Tutti i medici' }, ...dentists.map((d) => ({ value: d.id, label: fullName(d, true) }))]} />
        </div>
        <DataTable
          data={rows} columns={columns} resetKey={`${q}|${status}|${dentist}`} initialSort={[{ id: 'date', desc: true }]} minWidth={920}
          onRowClick={(r) => navigate(`/prescriptions/${r.id}/print`)}
          mobileCard={(r) => <div><div className="flex items-center justify-between gap-2"><p className="truncate font-medium">{r.patientName}</p><StatusBadge def={prescriptionStatus[r.status]} /></div><p className="truncate text-[13px]">{r.summary}</p><p className="text-xs text-muted">{formatDate(r.date)} · {r.dentistName}</p></div>}
          empty={<EmptyState icon={<Pill className="size-5" />} title="Nessuna prescrizione" action={amPrescriber ? <Button variant="primary" onClick={() => setForm({})}>Nuova prescrizione</Button> : undefined} />}
        />
      </Card>
      <PrescriptionForm state={form} onClose={() => setForm(null)} />
    </div>
  )
}

type ItemDraft = Omit<PrescriptionItem, 'id'> & { key: string }
const emptyItem = (): ItemDraft => ({ key: Math.random().toString(36).slice(2), medicineId: undefined, medicineName: '', dosage: '', frequency: '', duration: '', instructions: '' })

function PrescriptionForm({ state, onClose }: { state: { rx?: Prescription; patientId?: string } | null; onClose: () => void }) {
  const toast = useToast()
  const navigate = useNavigate()
  const patients = useVisiblePatients()
  const medicines = useDB((s) => s.medicines).filter((m) => !m.archived)
  const [patientId, setPatientId] = useState('')
  const [date, setDate] = useState(toISODate(new Date()))
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<ItemDraft[]>([emptyItem()])
  const [busy, setBusy] = useState<'draft' | 'sign' | null>(null)
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (!state) return
    setTried(false)
    if (state.rx) {
      setPatientId(state.rx.patientId); setDate(state.rx.date); setNotes(state.rx.notes)
      setItems(state.rx.items.map((i) => ({ ...i, key: i.id })))
    } else {
      setPatientId(state.patientId ?? ''); setDate(toISODate(new Date())); setNotes(''); setItems([emptyItem()])
    }
  }, [state])

  const patient = patients.find((p) => p.id === patientId)
  const upd = (key: string, patch: Partial<ItemDraft>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)))
  const missing = (i: ItemDraft, f: keyof ItemDraft) => tried && !String(i[f] ?? '').trim() ? 'Campo obbligatorio' : undefined

  const save = async (sign: boolean) => {
    setTried(true)
    if (!patientId) return toast.error('Seleziona il paziente')
    if (items.some((i) => !i.medicineName.trim() || !i.dosage.trim() || !i.frequency.trim() || !i.duration.trim())) return toast.error('Completa i dati dei farmaci', 'Per ogni farmaco indica nome, dose, frequenza e durata.')
    setBusy(sign ? 'sign' : 'draft')
    try {
      const rx = await savePrescription({ patientId, date, notes, items: items.map(({ key: _k, ...i }) => i) }, { id: state?.rx?.id, sign })
      toast.success(sign ? 'Prescrizione firmata' : 'Bozza salvata', rx.code)
      onClose()
      if (sign) navigate(`/prescriptions/${rx.id}/print`)
    } catch (e) { toast.fromError(e) } finally { setBusy(null) }
  }

  return (
    <SlideOver
      open={!!state} onClose={onClose} width="lg"
      title={state?.rx ? `Modifica bozza ${state.rx.code}` : 'Nuova prescrizione'}
      description="Tutti i dati clinici sono inseriti e approvati dal medico prescrittore."
      footer={<><Button onClick={onClose}>Annulla</Button><Button loading={busy === 'draft'} onClick={() => save(false)}>Salva bozza</Button><Button variant="primary" icon={<FileSignature className="size-4" />} loading={busy === 'sign'} onClick={() => save(true)}>Firma e emetti</Button></>}
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <Field label="Paziente" required error={tried && !patientId ? 'Seleziona il paziente' : undefined}>
            {(p) => <Combobox id={p.id} value={patientId} onChange={setPatientId} disabled={!!state?.rx} placeholder="Cerca paziente…" options={patients.filter((x) => x.status !== 'archived').map((x) => ({ value: x.id, label: `${x.lastName} ${x.firstName}`, description: x.code, leading: <Avatar first={x.firstName} last={x.lastName} size="xs" /> }))} />}
          </Field>
          <Field label="Data" required>{(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        </div>
        {patient && (patient.allergies.length > 0 || patient.medications.length > 0) && (
          <Callout tone="warning" title="Verifica prima di prescrivere">
            {patient.allergies.length > 0 && <p>Allergie: {patient.allergies.join(', ')}</p>}
            {patient.medications.length > 0 && <p>Farmaci in uso: {patient.medications.join(', ')}</p>}
          </Callout>
        )}
        <Callout>Il sistema non suggerisce farmaci, dosi o posologie. Il catalogo serve solo a riportare il nome del prodotto.</Callout>

        <div className="space-y-3">
          {items.map((i, idx) => (
            <div key={i.key} className="rounded-xl border border-line p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[13px] font-semibold">Farmaco {idx + 1}</p>
                {items.length > 1 && <IconButton size="sm" label={`Rimuovi farmaco ${idx + 1}`} onClick={() => setItems((l) => l.filter((x) => x.key !== i.key))}><Trash2 className="size-4" /></IconButton>}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Farmaco" required error={missing(i, 'medicineName')} className="sm:col-span-2" hint="Scegli dal catalogo o scrivi il nome del farmaco">
                  {(p) => (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="sm:w-1/2"><Combobox id={p.id} value={i.medicineId ?? ''} placeholder="Dal catalogo…"
                        options={medicines.map((m) => ({ value: m.id, label: `${m.name} ${m.strength}`, description: `${m.activeIngredient} · ${m.form}` }))}
                        onChange={(v) => { const m = medicines.find((x) => x.id === v); upd(i.key, { medicineId: v || undefined, medicineName: m ? `${m.name} ${m.strength} (${m.form})` : i.medicineName }) }} /></div>
                      <Input aria-label="Nome del farmaco" className="sm:w-1/2" value={i.medicineName} onChange={(e) => upd(i.key, { medicineName: e.target.value, medicineId: undefined })} placeholder="Nome commerciale, dosaggio, forma" />
                    </div>
                  )}
                </Field>
                <Field label="Dose" required error={missing(i, 'dosage')}>{(p) => <Input {...p} value={i.dosage} onChange={(e) => upd(i.key, { dosage: e.target.value })} />}</Field>
                <Field label="Frequenza" required error={missing(i, 'frequency')}>{(p) => <Input {...p} value={i.frequency} onChange={(e) => upd(i.key, { frequency: e.target.value })} />}</Field>
                <Field label="Durata" required error={missing(i, 'duration')}>{(p) => <Input {...p} value={i.duration} onChange={(e) => upd(i.key, { duration: e.target.value })} />}</Field>
                <Field label="Istruzioni per il paziente">{(p) => <Input {...p} value={i.instructions} onChange={(e) => upd(i.key, { instructions: e.target.value })} />}</Field>
              </div>
            </div>
          ))}
          <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setItems((l) => [...l, emptyItem()])}>Aggiungi farmaco</Button>
        </div>
        <Field label="Note">{(p) => <Textarea {...p} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
        <p className="text-xs text-muted"><Badge tone="info" className="mr-1">Firma</Badge>Firmando confermi di aver verificato anamnesi, allergie e interazioni. Le bozze restano modificabili solo dal medico che le ha redatte.</p>
      </div>
    </SlideOver>
  )
}
