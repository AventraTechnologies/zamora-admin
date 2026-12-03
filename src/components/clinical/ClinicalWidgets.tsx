import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, ClipboardPlus, FileText, NotebookPen, Plus } from 'lucide-react'
import type { ClinicalNote, ClinicalNoteKind, PlanItem, PlanStatus, ToothCondition } from '@/types'
import { useDB } from '@/store/db'
import { useCan, useCurrentUser } from '@/hooks/useAuth'
import { useDentists, useStaffMap, useTreatmentMap } from '@/hooks/data'
import { Button } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Field, Input, Select, Textarea } from '@/components/ui/Form'
import { Modal } from '@/components/ui/Overlay'
import { Combobox } from '@/components/ui/Combobox'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { Menu } from '@/components/ui/Menu'
import { clinicalNoteKind, planStatus, toothCondition } from '@/lib/labels'
import { addClinicalNote, completePlanItem, createPlanItem, planTransitions, recordTooth, setPlanStatus } from '@/services/clinic'
import { fullName } from '@/services/derived'
import { formatDateTime, formatEUR } from '@/utils/format'
import { toothName } from './DentalChart'
import { cn } from '@/utils/cn'

/* ───────────── Pannello del dente selezionato ───────────── */

export function ToothPanel({ patientId, tooth, onProposePlan }: { patientId: string; tooth: number; onProposePlan: (tooth: number) => void }) {
  const can = useCan()
  const toast = useToast()
  const sMap = useStaffMap()
  const tMap = useTreatmentMap()
  const records = useDB((s) => s.toothRecords)
  const planItems = useDB((s) => s.planItems)
  const notes = useDB((s) => s.clinicalNotes)
  const history = useMemo(() => records.filter((r) => r.patientId === patientId && r.tooth === tooth).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)), [records, patientId, tooth])
  const plans = planItems.filter((p) => p.patientId === patientId && p.tooth === tooth)
  const procedures = notes.filter((n) => n.patientId === patientId && n.teeth.includes(tooth) && n.kind === 'procedure').sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const current = history[0]?.condition ?? 'healthy'
  const [cond, setCond] = useState<ToothCondition>(current)
  const [note, setNote] = useState('')
  const [surfaces, setSurfaces] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setCond(current); setNote(''); setSurfaces('') }, [tooth, current])

  const save = async () => {
    setBusy(true)
    try {
      await recordTooth(patientId, tooth, cond, note, surfaces || undefined)
      toast.success(`Elemento ${tooth} aggiornato`, `Osservazione registrata: ${toothCondition[cond].label}`)
      setNote('')
    } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs text-muted">Elemento {tooth}</p>
        <p className="font-display text-base font-semibold">{toothName(tooth)}</p>
        <div className="mt-2 flex items-center gap-2">
          <span className="text-xs text-muted">Stato attuale:</span>
          <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: toothCondition[current].fill, color: toothCondition[current].color, boxShadow: `inset 0 0 0 1px ${toothCondition[current].color}40` }}>
            {toothCondition[current].label}
          </span>
        </div>
      </div>

      {can('clinical.edit') && (
        <div className="space-y-3 rounded-lg border border-line bg-canvas/50 p-3.5">
          <p className="text-xs font-semibold text-ink">Registra osservazione</p>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Condizione">
              {(p) => (
                <Select {...p} value={cond} onChange={(e) => setCond(e.target.value as ToothCondition)}>
                  {(Object.keys(toothCondition) as ToothCondition[]).map((k) => <option key={k} value={k}>{toothCondition[k].label}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Superfici" hint="es. MO, DOV">{(p) => <Input {...p} value={surfaces} onChange={(e) => setSurfaces(e.target.value.toUpperCase())} maxLength={8} />}</Field>
          </div>
          <Field label="Nota clinica">{(p) => <Textarea {...p} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Osservazioni sull’elemento" />}</Field>
          <p className="text-[11px] text-muted">Registra un’osservazione, non una prestazione eseguita: le procedure si registrano completando un trattamento.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" loading={busy} onClick={save} disabled={cond === current && !note.trim()}>Salva osservazione</Button>
            {can('plans.manage') && <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => onProposePlan(tooth)}>Proponi trattamento</Button>}
          </div>
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">Trattamenti pianificati</p>
        {plans.filter((p) => p.status !== 'completed').length === 0 ? <p className="text-[13px] text-muted">Nessuno.</p> : (
          <ul className="space-y-1.5">
            {plans.filter((p) => p.status !== 'completed').map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 text-[13px]">
                <span className="truncate">{tMap.get(p.treatmentId)?.name}</span>
                <StatusBadge def={planStatus[p.status]} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">Procedure eseguite</p>
        {procedures.length === 0 ? <p className="text-[13px] text-muted">Nessuna procedura registrata.</p> : (
          <ul className="space-y-2">
            {procedures.map((n) => (
              <li key={n.id} className="text-[13px]">
                <p className="font-medium">{n.title}</p>
                <p className="text-xs text-muted">{formatDateTime(n.createdAt)} · {fullName(sMap.get(n.authorId), true)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">Storico osservazioni</p>
        {history.length === 0 ? <p className="text-[13px] text-muted">Nessuna osservazione: elemento considerato sano.</p> : (
          <ol className="relative space-y-3 border-l border-line pl-4">
            {history.map((h) => (
              <li key={h.id} className="relative text-[13px]">
                <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-2 ring-white" style={{ background: toothCondition[h.condition].color }} />
                <p className="font-medium">{toothCondition[h.condition].label}{h.surfaces ? ` · ${h.surfaces}` : ''}</p>
                {h.note && <p className="text-muted">{h.note}</p>}
                <p className="text-xs text-subtle">{formatDateTime(h.recordedAt)} · {fullName(sMap.get(h.recordedBy), true)}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}

/* ───────────── Nuovo trattamento nel piano di cura ───────────── */

export function PlanItemModal({ open, onClose, patientId, tooth }: { open: boolean; onClose: () => void; patientId: string; tooth?: number | null }) {
  const cu = useCurrentUser()
  const toast = useToast()
  const treatments = useDB((s) => s.treatments)
  const cats = useDB((s) => s.treatmentCategories)
  const dentists = useDentists()
  const [treatmentId, setT] = useState('')
  const [toothV, setTooth] = useState('')
  const [cost, setCost] = useState('')
  const [dentistId, setDentist] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<PlanStatus>('proposed')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setT(''); setTooth(tooth ? String(tooth) : ''); setCost(''); setNotes(''); setStatus('proposed'); setErr(null)
    setDentist(cu?.staff.bookable ? cu.staff.id : dentists[0]?.id ?? '')
  }, [open, tooth, cu, dentists])
  const options = treatments.filter((t) => t.active).map((t) => ({ value: t.id, label: t.name, description: `${cats.find((c) => c.id === t.categoryId)?.name} · ${formatEUR(t.price)}` }))

  const save = async () => {
    if (!treatmentId) return setErr('Seleziona un trattamento.')
    const n = toothV ? Number(toothV) : undefined
    if (n !== undefined && !(/^[1-8][1-8]$/.test(toothV))) return setErr('Numero elemento FDI non valido (11–48, 51–85).')
    setBusy(true)
    try {
      await createPlanItem({ patientId, treatmentId, tooth: n, estimatedCost: Number(cost) || 0, dentistId, notes, status })
      toast.success('Trattamento aggiunto al piano di cura', 'Stato: ' + planStatus[status].label)
      onClose()
    } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }

  return (
    <Modal open={open} onClose={onClose} title="Proponi trattamento" description="Il trattamento entra nel piano di cura come proposta: non viene registrato come eseguito."
      footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={save}>Aggiungi al piano</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {err && <Callout tone="danger" className="sm:col-span-2">{err}</Callout>}
        <Field label="Trattamento" required className="sm:col-span-2">
          {(p) => <Combobox id={p.id} options={options} value={treatmentId} onChange={(v) => { setT(v); setCost(String(treatments.find((t) => t.id === v)?.price ?? '')) }} placeholder="Cerca nel listino…" />}
        </Field>
        <Field label="Elemento (FDI)" hint="Facoltativo">{(p) => <Input {...p} inputMode="numeric" maxLength={2} value={toothV} onChange={(e) => setTooth(e.target.value.replace(/\D/g, ''))} placeholder="es. 36" />}</Field>
        <Field label="Costo stimato (€)">{(p) => <Input {...p} type="number" min={0} step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} />}</Field>
        <Field label="Medico">
          {(p) => <Select {...p} value={dentistId} onChange={(e) => setDentist(e.target.value)}>{dentists.map((d) => <option key={d.id} value={d.id}>{fullName(d, true)}</option>)}</Select>}
        </Field>
        <Field label="Stato iniziale">
          {(p) => (
            <Select {...p} value={status} onChange={(e) => setStatus(e.target.value as PlanStatus)}>
              <option value="proposed">Proposto</option>
              <option value="awaiting_approval">In attesa di approvazione del paziente</option>
              <option value="approved">Approvato dal paziente</option>
            </Select>
          )}
        </Field>
        <Field label="Note" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
      </div>
    </Modal>
  )
}

/* ───────────── Completamento esplicito di un trattamento ───────────── */

export function CompletePlanModal({ item, onClose }: { item: PlanItem | null; onClose: () => void }) {
  const toast = useToast()
  const tMap = useTreatmentMap()
  const appts = useDB((s) => s.appointments)
  const [body, setBody] = useState('')
  const [follow, setFollow] = useState('')
  const [apptId, setAppt] = useState('')
  const [cond, setCond] = useState<'' | ToothCondition>('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setBody(''); setFollow(''); setAppt(''); setCond('') }, [item])
  if (!item) return <Modal open={false} onClose={onClose} title="">{null}</Modal>
  const tr = tMap.get(item.treatmentId)
  const patientAppts = appts.filter((a) => a.patientId === item.patientId && ['completed', 'in_progress'].includes(a.status)).sort((a, b) => b.start.localeCompare(a.start)).slice(0, 10)
  const save = async () => {
    setBusy(true)
    try {
      await completePlanItem(item.id, { body, appointmentId: apptId || undefined, followUpInstructions: follow || undefined, resultingCondition: cond || undefined })
      toast.success('Procedura registrata', `${tr?.name} completato`)
      onClose()
    } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open={!!item} onClose={onClose} title={`Registra procedura eseguita`} description={`${tr?.name}${item.tooth ? ` — elemento ${item.tooth}` : ''}`}
      footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} disabled={!body.trim()} onClick={save} icon={<CheckCircle2 className="size-4" />}>Conferma esecuzione</Button></>}>
      <div className="space-y-4">
        <Callout tone="warning">Confermi che la prestazione è stata effettivamente eseguita. La registrazione viene firmata con il tuo nome e non può essere annullata.</Callout>
        <Field label="Descrizione della procedura" required>{(p) => <Textarea {...p} rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Anestesia, tecnica, materiali, decorso…" data-autofocus />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Appuntamento collegato">
            {(p) => <Select {...p} value={apptId} onChange={(e) => setAppt(e.target.value)}><option value="">Nessuno</option>{patientAppts.map((a) => <option key={a.id} value={a.id}>{formatDateTime(a.start)} · {tMap.get(a.treatmentId ?? '')?.name ?? a.code}</option>)}</Select>}
          </Field>
          {item.tooth && (
            <Field label={`Nuovo stato dell’elemento ${item.tooth}`}>
              {(p) => <Select {...p} value={cond} onChange={(e) => setCond(e.target.value as ToothCondition)}><option value="">Non aggiornare</option>{(Object.keys(toothCondition) as ToothCondition[]).map((k) => <option key={k} value={k}>{toothCondition[k].label}</option>)}</Select>}
            </Field>
          )}
        </div>
        <Field label="Istruzioni di follow-up">{(p) => <Textarea {...p} rows={2} value={follow} onChange={(e) => setFollow(e.target.value)} placeholder="es. Controllo a 7 giorni" />}</Field>
      </div>
    </Modal>
  )
}

/* ───────────── Piano di cura (elenco) ───────────── */

export function PlanList({ patientId }: { patientId: string }) {
  const can = useCan()
  const toast = useToast()
  const tMap = useTreatmentMap()
  const sMap = useStaffMap()
  const items = useDB((s) => s.planItems)
  const [complete, setComplete] = useState<PlanItem | null>(null)
  const [adding, setAdding] = useState(false)
  const list = useMemo(() => items.filter((p) => p.patientId === patientId), [items, patientId])
  const groups: { title: string; statuses: PlanStatus[] }[] = [
    { title: 'Proposti', statuses: ['proposed', 'awaiting_approval'] },
    { title: 'Approvati e in corso', statuses: ['approved', 'in_progress'] },
    { title: 'Completati', statuses: ['completed'] },
    { title: 'Annullati', statuses: ['cancelled'] },
  ]
  const open = list.filter((p) => !['completed', 'cancelled'].includes(p.status))
  const totalOpen = open.reduce((s, p) => s + p.estimatedCost, 0)
  const totalDone = list.filter((p) => p.status === 'completed').reduce((s, p) => s + p.estimatedCost, 0)

  const move = async (p: PlanItem, s: PlanStatus) => {
    try { await setPlanStatus(p.id, s); toast.success('Stato aggiornato', planStatus[s].label) } catch (e) { toast.fromError(e) }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-6 text-[13px]">
          <div><p className="text-xs text-muted">Preventivo aperto</p><p className="font-display text-lg font-bold tabular">{formatEUR(totalOpen)}</p></div>
          <div><p className="text-xs text-muted">Eseguito</p><p className="font-display text-lg font-bold tabular">{formatEUR(totalDone)}</p></div>
          <div><p className="text-xs text-muted">Voci aperte</p><p className="font-display text-lg font-bold tabular">{open.length}</p></div>
        </div>
        {can('plans.manage') && <Button variant="primary" size="sm" icon={<ClipboardPlus className="size-4" />} onClick={() => setAdding(true)}>Proponi trattamento</Button>}
      </div>
      {list.length === 0 ? <EmptyState title="Nessun piano di cura" description="Le proposte di trattamento compariranno qui." /> : (
        <div className="space-y-5">
          {groups.map((g) => {
            const rows = list.filter((p) => g.statuses.includes(p.status)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            if (!rows.length) return null
            return (
              <div key={g.title}>
                <p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">{g.title} · {rows.length}</p>
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {rows.slice(0, g.statuses.includes('completed') ? 15 : 50).map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="truncate text-[13px] font-medium">{tMap.get(p.treatmentId)?.name}{p.tooth ? <span className="ml-1.5 rounded bg-primary-50 px-1.5 py-0.5 text-[11px] text-primary">el. {p.tooth}</span> : null}</p>
                        <p className="truncate text-xs text-muted">{fullName(sMap.get(p.dentistId), true)} · {p.status === 'completed' ? `eseguito il ${formatDateTime(p.completedAt)}` : `aggiornato il ${formatDateTime(p.updatedAt)}`}{p.notes ? ` · ${p.notes}` : ''}</p>
                      </div>
                      <span className="text-[13px] font-medium tabular">{formatEUR(p.estimatedCost)}</span>
                      <StatusBadge def={planStatus[p.status]} />
                      {can('plans.manage') && p.status !== 'completed' && (
                        <Menu
                          trigger={(t) => <Button {...t} size="sm">Azioni</Button>}
                          items={[
                            ...planTransitions(p.status).map((s) => ({ label: `Segna come “${planStatus[s].label}”`, onSelect: () => move(p, s), danger: s === 'cancelled' })),
                            ...(['approved', 'in_progress'].includes(p.status) && can('clinical.edit') ? [{ type: 'separator' as const }, { label: 'Registra procedura eseguita…', icon: <CheckCircle2 />, onSelect: () => setComplete(p) }] : []),
                          ]}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
      <CompletePlanModal item={complete} onClose={() => setComplete(null)} />
      <PlanItemModal open={adding} onClose={() => setAdding(false)} patientId={patientId} />
    </div>
  )
}

/* ───────────── Note cliniche ───────────── */

const NOTE_KINDS: ClinicalNoteKind[] = ['examination', 'diagnosis', 'observation', 'follow_up', 'note', 'communication']

export function ClinicalNoteModal({ open, onClose, patientId, defaultKind = 'examination' }: { open: boolean; onClose: () => void; patientId: string; defaultKind?: ClinicalNoteKind }) {
  const can = useCan()
  const toast = useToast()
  const [kind, setKind] = useState<ClinicalNoteKind>(defaultKind)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [teeth, setTeeth] = useState('')
  const [follow, setFollow] = useState('')
  const [busy, setBusy] = useState(false)
  const kinds = can('clinical.edit') ? NOTE_KINDS : (['note', 'communication'] as ClinicalNoteKind[])
  useEffect(() => { if (open) { setKind(kinds.includes(defaultKind) ? defaultKind : kinds[0]); setTitle(''); setBody(''); setTeeth(''); setFollow('') } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    setBusy(true)
    try {
      const t = teeth.split(/[\s,;]+/).map(Number).filter((n) => /^[1-8][1-8]$/.test(String(n)))
      await addClinicalNote({ patientId, kind, title, body, teeth: t, followUpInstructions: follow || undefined })
      toast.success('Nota registrata')
      onClose()
    } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={onClose} title="Nuova nota" description="La nota viene firmata con il tuo nome, data e ora."
      footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} disabled={!title.trim() || !body.trim()} onClick={save}>Salva nota</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tipo">
          {(p) => <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as ClinicalNoteKind)}>{kinds.map((k) => <option key={k} value={k}>{clinicalNoteKind[k].label}</option>)}</Select>}
        </Field>
        <Field label="Elementi (FDI)" hint="Separati da virgola">{(p) => <Input {...p} value={teeth} onChange={(e) => setTeeth(e.target.value)} placeholder="es. 36, 37" />}</Field>
        <Field label="Titolo" required className="sm:col-span-2">{(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} data-autofocus />}</Field>
        <Field label="Descrizione" required className="sm:col-span-2">{(p) => <Textarea {...p} rows={5} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
        {kind !== 'communication' && kind !== 'note' && <Field label="Istruzioni di follow-up" className="sm:col-span-2">{(p) => <Textarea {...p} rows={2} value={follow} onChange={(e) => setFollow(e.target.value)} />}</Field>}
      </div>
    </Modal>
  )
}

export function NotesTimeline({ notes, empty = 'Nessuna nota registrata.' }: { notes: ClinicalNote[]; empty?: string }) {
  const sMap = useStaffMap()
  const [limit, setLimit] = useState(15)
  if (!notes.length) return <EmptyState icon={<NotebookPen className="size-5" />} title={empty} />
  const sorted = [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return (
    <div>
      <ol className="relative space-y-5 border-l border-line pl-5">
        {sorted.slice(0, limit).map((n) => {
          const k = clinicalNoteKind[n.kind]
          return (
            <li key={n.id} className="relative">
              <span className={cn('absolute top-1 -left-[27px] grid size-3.5 place-items-center rounded-full ring-4 ring-white', n.kind === 'procedure' ? 'bg-success' : n.kind === 'diagnosis' ? 'bg-violet-500' : 'bg-teal')} />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={k.tone}>{k.label}</Badge>
                <span className="text-xs text-muted">{formatDateTime(n.createdAt)} · {fullName(sMap.get(n.authorId), true)}</span>
                {n.teeth.length > 0 && <span className="text-xs text-muted">· el. {n.teeth.join(', ')}</span>}
              </div>
              <p className="mt-1.5 text-[13.5px] font-medium">{n.title}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed whitespace-pre-line text-muted">{n.body}</p>
              {n.followUpInstructions && <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-teal-50 px-2.5 py-1.5 text-xs text-teal-700"><FileText className="mt-0.5 size-3.5 shrink-0" />Follow-up: {n.followUpInstructions}</p>}
            </li>
          )
        })}
      </ol>
      {sorted.length > limit && <Button variant="ghost" size="sm" className="mt-4" onClick={() => setLimit((l) => l + 20)}>Mostra altre {Math.min(20, sorted.length - limit)} note</Button>}
    </div>
  )
}
