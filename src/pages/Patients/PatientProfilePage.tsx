import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle, Archive, ArchiveRestore, CalendarPlus, ClipboardList, Download, Eye, FilePlus2, FileText, HeartPulse, Image, Lock, Mail, MapPin, MessageSquare,
  MoreHorizontal, NotebookPen, Paperclip, Pencil, Phone, Pill, Receipt, Smile, Trash2, Upload, UserRound, CalendarClock,
} from 'lucide-react'
import type { DocumentType, Patient } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useInvoiceViews, useStaffMap, useTreatmentMap, useVisibleAppointments, useVisiblePatientIdSet } from '@/hooks/data'
import { Card, CardBody, CardHeader, KeyValue } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Tabs, Segmented, type TabDef } from '@/components/ui/Tabs'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { Menu } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Overlay'
import { Checkbox, Field, Input, Select, Switch } from '@/components/ui/Form'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { Forbidden } from '@/components/common/Guard'
import { DentalChart, ChartLegend } from '@/components/clinical/DentalChart'
import { ClinicalNoteModal, NotesTimeline, PlanItemModal, PlanList, ToothPanel } from '@/components/clinical/ClinicalWidgets'
import { PatientForm } from './PatientForm'
import {
  appointmentStatus, appointmentType, communicationChannel, communicationKind, communicationStatus, consentType, documentType, gender, invoiceStatus,
  patientStatus, paymentMethod, prescriptionStatus,
} from '@/lib/labels'
import { fullName } from '@/services/derived'
import { addDocument, logClinicalAccess, removeDocument, sessionFiles, setConsent, setPatientStatus } from '@/services/clinic'
import { ageFrom } from '@/utils/date'
import { fileSize, formatDate, formatDateLong, formatDateTime, formatEUR, formatTime } from '@/utils/format'
import { cn } from '@/utils/cn'
import type { ConsentType } from '@/types'

type TabId = 'overview' | 'medical' | 'dental' | 'appointments' | 'plans' | 'prescriptions' | 'billing' | 'documents' | 'notes'

export default function PatientProfilePage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const patient = useDB((s) => s.patients.find((p) => p.id === id))
  const visible = useVisiblePatientIdSet()
  const sMap = useStaffMap()
  const tab = (params.get('tab') as TabId) || 'overview'
  const setTab = (t: TabId) => { params.set('tab', t); setParams(params, { replace: true }) }
  const [editOpen, setEditOpen] = useState(false)

  useEffect(() => { if (patient && can('clinical.view')) logClinicalAccess(patient.id) }, [patient?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const appts = useVisibleAppointments()
  const myAppts = useMemo(() => appts.filter((a) => a.patientId === id), [appts, id])
  const nowIso = new Date().toISOString()
  const lastVisit = myAppts.filter((a) => a.status === 'completed').sort((a, b) => b.start.localeCompare(a.start))[0]
  const nextAppt = myAppts.filter((a) => a.start > nowIso && ['scheduled', 'confirmed'].includes(a.status)).sort((a, b) => a.start.localeCompare(b.start))[0]
  const invoices = useInvoiceViews()
  const myInvoices = useMemo(() => invoices.filter((i) => i.patientId === id), [invoices, id])
  const balance = myInvoices.reduce((s, i) => s + i.balance, 0)

  if (!patient) {
    return <Card className="mx-auto mt-10 max-w-lg"><EmptyState title="Paziente non trovato" description="Il paziente potrebbe essere stato rimosso." action={<Link to="/patients"><Button>Torna ai pazienti</Button></Link>} /></Card>
  }
  if (!visible.has(patient.id)) return <Forbidden />

  const tabs: TabDef<TabId>[] = [
    { id: 'overview', label: 'Panoramica', icon: <UserRound /> },
    { id: 'medical', label: 'Anamnesi', icon: <HeartPulse />, hidden: !can('clinical.view') },
    { id: 'dental', label: 'Cartella dentale', icon: <Smile />, hidden: !can('clinical.view') },
    { id: 'appointments', label: 'Appuntamenti', icon: <CalendarClock />, count: myAppts.length, hidden: !can('appointments.view') },
    { id: 'plans', label: 'Piani di cura', icon: <ClipboardList />, hidden: !can('clinical.view') },
    { id: 'prescriptions', label: 'Prescrizioni', icon: <Pill />, hidden: !can('prescriptions.view') },
    { id: 'billing', label: 'Fatturazione', icon: <Receipt />, hidden: !can('billing.view') },
    { id: 'documents', label: 'Documenti', icon: <Paperclip />, hidden: !can('documents.view') && !can('patients.edit') },
    { id: 'notes', label: 'Note', icon: <NotebookPen /> },
  ]
  const activeTab = tabs.find((t) => t.id === tab && !t.hidden) ? tab : 'overview'
  const dentist = sMap.get(patient.assignedDentistId ?? '')

  const archive = async () => {
    const r = await confirm({ title: `Archiviare ${fullName(patient)}?`, description: 'I dati restano conservati e il paziente può essere ripristinato in qualsiasi momento.', confirmLabel: 'Archivia' })
    if (!r.ok) return
    try { await setPatientStatus(patient.id, 'archived'); toast.success('Paziente archiviato') } catch (e) { toast.fromError(e, 'Archiviazione non riuscita') }
  }

  return (
    <div>
      <nav aria-label="Percorso" className="mb-3 text-xs text-muted"><Link to="/patients" className="hover:text-ink">Pazienti</Link> <span className="mx-1">/</span> <span className="text-ink">{fullName(patient)}</span></nav>

      {/* Intestazione */}
      <Card className="overflow-hidden">
        <div className="h-16 bg-[linear-gradient(110deg,#123047,#1b4a63_55%,#2a9d8f)]" aria-hidden />
        <div className="flex flex-wrap items-end gap-4 px-5 pb-5 sm:px-6">
          <Avatar first={patient.firstName} last={patient.lastName} size="xl" className="-mt-8 ring-4 ring-white" />
          <div className="min-w-0 flex-1 basis-64 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">{patient.firstName} {patient.lastName}</h1>
              <StatusBadge def={patientStatus[patient.status]} />
              {balance > 0 && can('billing.view') && <Badge tone="warning">Saldo aperto {formatEUR(balance)}</Badge>}
            </div>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
              <span className="font-mono text-xs">{patient.code}</span>
              <span>{ageFrom(patient.dob)} anni · {gender[patient.gender]}</span>
              <a href={`tel:${patient.phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1 hover:text-ink"><Phone className="size-3.5" />{patient.phone}</a>
              {patient.email && <a href={`mailto:${patient.email}`} className="inline-flex items-center gap-1 hover:text-ink"><Mail className="size-3.5" />{patient.email}</a>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {can('appointments.manage') && <Button variant="primary" icon={<CalendarPlus className="size-4" />} onClick={() => navigate(`/appointments?new=1&patient=${patient.id}`)}>Nuovo appuntamento</Button>}
            {can('patients.edit') && <Button icon={<Pencil className="size-4" />} onClick={() => setEditOpen(true)}>Modifica</Button>}
            <Menu
              trigger={(t) => <IconButton {...t} label="Altre azioni" variant="secondary"><MoreHorizontal className="size-4" /></IconButton>}
              items={[
                { label: 'Crea fattura', icon: <FilePlus2 />, disabled: !can('billing.manage'), onSelect: () => navigate(`/billing?new=1&patient=${patient.id}`) },
                { label: 'Nuova prescrizione', icon: <Pill />, disabled: !can('prescriptions.manage'), onSelect: () => navigate(`/prescriptions?new=1&patient=${patient.id}`) },
                { type: 'separator' },
                patient.status === 'archived'
                  ? { label: 'Ripristina paziente', icon: <ArchiveRestore />, disabled: !can('patients.archive'), onSelect: async () => { try { await setPatientStatus(patient.id, 'active'); toast.success('Paziente riattivato') } catch (e) { toast.fromError(e) } } }
                  : { label: 'Archivia paziente', icon: <Archive />, danger: true, disabled: !can('patients.archive'), onSelect: archive },
              ]}
            />
          </div>
        </div>
        {can('clinical.view') && patient.alerts.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-red-100 bg-danger-50/60 px-5 py-2.5 sm:px-6" role="note">
            <AlertTriangle className="size-4 text-danger" aria-hidden />
            <span className="text-xs font-semibold text-red-800">Avvisi clinici:</span>
            {patient.alerts.map((a) => <Badge key={a} tone="danger">{a}</Badge>)}
          </div>
        )}
        <div className="grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-4">
          {[
            { l: 'Ultima visita', v: lastVisit ? formatDate(lastVisit.start) : '—' },
            { l: 'Prossimo appuntamento', v: nextAppt ? `${formatDate(nextAppt.start)} ${formatTime(nextAppt.start)}` : '—' },
            { l: 'Medico di riferimento', v: dentist ? fullName(dentist, true) : '—' },
            { l: 'Paziente dal', v: formatDate(patient.registeredAt) },
          ].map((k) => (
            <div key={k.l} className="bg-white px-5 py-3 sm:px-6"><p className="text-xs text-muted">{k.l}</p><p className="mt-0.5 truncate text-[13.5px] font-medium tabular">{k.v}</p></div>
          ))}
        </div>
      </Card>

      <Tabs tabs={tabs} value={activeTab} onChange={setTab} className="mt-6 mb-5" layoutId="patient-tabs" />

      {activeTab === 'overview' && <OverviewTab patient={patient} />}
      {activeTab === 'medical' && <MedicalTab patient={patient} onEdit={() => setEditOpen(true)} />}
      {activeTab === 'dental' && <DentalTab patient={patient} />}
      {activeTab === 'appointments' && <AppointmentsTab patient={patient} />}
      {activeTab === 'plans' && <Card><CardBody><PlanList patientId={patient.id} /></CardBody></Card>}
      {activeTab === 'prescriptions' && <PrescriptionsTab patient={patient} />}
      {activeTab === 'billing' && <BillingTab patient={patient} />}
      {activeTab === 'documents' && <DocumentsTab patient={patient} />}
      {activeTab === 'notes' && <NotesTab patient={patient} />}

      <PatientForm open={editOpen} onClose={() => setEditOpen(false)} patient={patient} />
    </div>
  )
}

/* ───────────── Panoramica ───────────── */
function OverviewTab({ patient }: { patient: Patient }) {
  const can = useCan()
  const toast = useToast()
  const sMap = useStaffMap()
  const [busy, setBusy] = useState<string | null>(null)
  const toggle = async (type: ConsentType, granted: boolean) => {
    setBusy(type)
    try { await setConsent(patient.id, type, granted); toast.success(granted ? 'Consenso registrato' : 'Consenso revocato') } catch (e) { toast.fromError(e) } finally { setBusy(null) }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Dati personali" />
        <CardBody>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <KeyValue label="Nome e cognome">{fullName(patient)}</KeyValue>
            <KeyValue label="ID paziente"><span className="font-mono text-xs">{patient.code}</span></KeyValue>
            <KeyValue label="Data di nascita">{formatDate(patient.dob)} ({ageFrom(patient.dob)} anni)</KeyValue>
            <KeyValue label="Sesso">{gender[patient.gender]}</KeyValue>
            <KeyValue label="Telefono">{patient.phone}</KeyValue>
            <KeyValue label="Email">{patient.email}</KeyValue>
            <KeyValue label="Indirizzo" className="sm:col-span-2">
              {patient.address ? <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5 text-muted" />{patient.address}, {patient.postalCode} {patient.city} ({patient.country})</span> : ''}
            </KeyValue>
            <KeyValue label="Contatto di emergenza" className="sm:col-span-2">
              {patient.emergencyContact.name ? `${patient.emergencyContact.name} (${patient.emergencyContact.relation}) · ${patient.emergencyContact.phone}` : ''}
            </KeyValue>
            <KeyValue label="Registrato il">{formatDate(patient.registeredAt)}</KeyValue>
            <KeyValue label="Medico di riferimento">{fullName(sMap.get(patient.assignedDentistId ?? ''), true)}</KeyValue>
            {patient.notes && <KeyValue label="Note amministrative" className="sm:col-span-2">{patient.notes}</KeyValue>}
          </dl>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Consensi e privacy" description="Registro dei consensi raccolti" icon={<Lock className="size-4" />} />
        <CardBody className="space-y-4">
          {(Object.keys(consentType) as ConsentType[]).map((t) => {
            const c = patient.consents.find((x) => x.type === t)
            return (
              <div key={t}>
                <Switch label={consentType[t]} checked={!!c?.granted} disabled={!can('patients.edit') || busy === t} onChange={(v) => toggle(t, v)}
                  description={c ? `${c.granted ? 'Concesso' : 'Revocato'} il ${formatDate(c.date)} · ${fullName(sMap.get(c.recordedBy))}` : 'Non registrato'} />
              </div>
            )
          })}
          <p className="text-[11.5px] text-muted">I promemoria via email/WhatsApp vengono preparati solo per i pazienti con il consenso alle comunicazioni.</p>
        </CardBody>
      </Card>
    </div>
  )
}

/* ───────────── Anamnesi ───────────── */
function MedicalTab({ patient, onEdit }: { patient: Patient; onEdit: () => void }) {
  const can = useCan()
  const List = ({ items, tone = 'neutral' as const, empty }: { items: string[]; tone?: 'neutral' | 'danger' | 'warning'; empty: string }) =>
    items.length ? <div className="flex flex-wrap gap-1.5">{items.map((i) => <Badge key={i} tone={tone}>{i}</Badge>)}</div> : <p className="text-[13px] text-muted">{empty}</p>
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader title="Avvisi clinici" icon={<AlertTriangle className="size-4" />} actions={can('patients.edit') && <Button size="sm" icon={<Pencil className="size-3.5" />} onClick={onEdit}>Aggiorna anamnesi</Button>} />
        <CardBody><List items={patient.alerts} tone="danger" empty="Nessun avviso clinico registrato." /></CardBody>
      </Card>
      <Card><CardHeader title="Allergie" /><CardBody><List items={patient.allergies} tone="warning" empty="Nessuna allergia nota." /></CardBody></Card>
      <Card><CardHeader title="Patologie in atto" /><CardBody><List items={patient.conditions} empty="Nessuna patologia riferita." /></CardBody></Card>
      <Card><CardHeader title="Farmaci assunti" /><CardBody><List items={patient.medications} empty="Nessun farmaco riferito." /></CardBody></Card>
      <Card><CardHeader title="Interventi chirurgici" /><CardBody><p className="text-[13.5px]">{patient.surgeries || <span className="text-muted">Nessuno riferito.</span>}</p></CardBody></Card>
      <Card className="lg:col-span-2"><CardHeader title="Anamnesi generale" /><CardBody><p className="text-[13.5px] leading-relaxed whitespace-pre-line">{patient.medicalHistory || '—'}</p></CardBody></Card>
    </div>
  )
}

/* ───────────── Cartella dentale ───────────── */
function DentalTab({ patient }: { patient: Patient }) {
  const records = useDB((s) => s.toothRecords)
  const plans = useDB((s) => s.planItems)
  const notes = useDB((s) => s.clinicalNotes)
  const can = useCan()
  const age = ageFrom(patient.dob)
  const [dentition, setDentition] = useState<'permanent' | 'primary'>(age < 7 ? 'primary' : 'permanent')
  const [selected, setSelected] = useState<number | null>(null)
  const [planTooth, setPlanTooth] = useState<number | null>(null)
  const [noteOpen, setNoteOpen] = useState(false)
  const myRecords = useMemo(() => records.filter((r) => r.patientId === patient.id), [records, patient.id])
  const myPlans = useMemo(() => plans.filter((r) => r.patientId === patient.id), [plans, patient.id])
  const clinical = useMemo(() => notes.filter((n) => n.patientId === patient.id && ['examination', 'diagnosis', 'procedure', 'observation', 'follow_up'].includes(n.kind)), [notes, patient.id])

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader
            title="Odontogramma"
            description="Numerazione FDI · seleziona un elemento per i dettagli"
            actions={<Segmented size="sm" value={dentition} onChange={(v) => { setDentition(v); setSelected(null) }} options={[{ value: 'permanent', label: 'Permanenti' }, { value: 'primary', label: 'Decidui' }]} />}
          />
          <CardBody>
            <DentalChart records={myRecords} plans={myPlans} selected={selected} onSelect={setSelected} dentition={dentition} />
            <div className="mt-5 border-t border-line pt-4"><ChartLegend /></div>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            {selected ? (
              <ToothPanel patientId={patient.id} tooth={selected} onProposePlan={(t) => setPlanTooth(t)} />
            ) : (
              <EmptyState icon={<Smile className="size-5" />} title="Nessun elemento selezionato" description="Seleziona un dente nell’odontogramma per vedere condizione, storico e trattamenti." />
            )}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Storico clinico" description="Esami, diagnosi, osservazioni e procedure eseguite" actions={can('clinical.edit') && <Button size="sm" variant="primary" icon={<NotebookPen className="size-3.5" />} onClick={() => setNoteOpen(true)}>Nuova registrazione</Button>} />
        <CardBody><NotesTimeline notes={clinical} empty="Nessuna registrazione clinica" /></CardBody>
      </Card>
      <PlanItemModal open={planTooth != null} onClose={() => setPlanTooth(null)} patientId={patient.id} tooth={planTooth} />
      <ClinicalNoteModal open={noteOpen} onClose={() => setNoteOpen(false)} patientId={patient.id} />
    </div>
  )
}

/* ───────────── Appuntamenti ───────────── */
function AppointmentsTab({ patient }: { patient: Patient }) {
  const appts = useVisibleAppointments()
  const sMap = useStaffMap()
  const tMap = useTreatmentMap()
  const rooms = useDB((s) => s.rooms)
  const can = useCan()
  const navigate = useNavigate()
  const mine = appts.filter((a) => a.patientId === patient.id)
  const nowIso = new Date().toISOString()
  const groups = [
    { title: 'In programma', items: mine.filter((a) => a.start >= nowIso && !['cancelled', 'no_show', 'completed'].includes(a.status)).sort((a, b) => a.start.localeCompare(b.start)) },
    { title: 'Precedenti', items: mine.filter((a) => (a.start < nowIso || a.status === 'completed') && !['cancelled'].includes(a.status)).sort((a, b) => b.start.localeCompare(a.start)) },
    { title: 'Annullati', items: mine.filter((a) => a.status === 'cancelled').sort((a, b) => b.start.localeCompare(a.start)) },
  ]
  return (
    <Card>
      <CardHeader title="Appuntamenti" description={`${mine.length} in totale`} actions={can('appointments.manage') && <Button size="sm" variant="primary" icon={<CalendarPlus className="size-3.5" />} onClick={() => navigate(`/appointments?new=1&patient=${patient.id}`)}>Nuovo appuntamento</Button>} />
      <CardBody className="space-y-6">
        {mine.length === 0 && <EmptyState title="Nessun appuntamento" />}
        {groups.map((g) => g.items.length > 0 && (
          <div key={g.title}>
            <p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">{g.title} · {g.items.length}</p>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {g.items.slice(0, 25).map((a) => (
                <li key={a.id}>
                  <Link to={`/appointments?open=${a.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-canvas">
                    <div className="w-32 shrink-0"><p className="text-[13px] font-medium tabular">{formatDate(a.start)}</p><p className="text-xs text-muted tabular">{formatTime(a.start)}–{formatTime(a.end)}</p></div>
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="truncate text-[13px]">{tMap.get(a.treatmentId ?? '')?.name ?? appointmentType[a.type]}</p>
                      <p className="truncate text-xs text-muted">{fullName(sMap.get(a.dentistId), true)} · {rooms.find((r) => r.id === a.roomId)?.name}{a.notes ? ` · ${a.notes}` : ''}{a.cancelReason ? ` · Motivo: ${a.cancelReason}` : ''}</p>
                    </div>
                    <StatusBadge def={appointmentStatus[a.status]} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </CardBody>
    </Card>
  )
}

/* ───────────── Prescrizioni ───────────── */
function PrescriptionsTab({ patient }: { patient: Patient }) {
  const rx = useDB((s) => s.prescriptions).filter((r) => r.patientId === patient.id).sort((a, b) => b.date.localeCompare(a.date))
  const sMap = useStaffMap()
  const can = useCan()
  const navigate = useNavigate()
  return (
    <Card>
      <CardHeader title="Prescrizioni" actions={can('prescriptions.manage') && <Button size="sm" variant="primary" icon={<Pill className="size-3.5" />} onClick={() => navigate(`/prescriptions?new=1&patient=${patient.id}`)}>Nuova prescrizione</Button>} />
      {rx.length === 0 ? <EmptyState icon={<Pill className="size-5" />} title="Nessuna prescrizione" /> : (
        <ul className="divide-y divide-line">
          {rx.map((r) => (
            <li key={r.id} className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted">{r.code}</span>
                <span className="text-[13px] font-medium">{formatDate(r.date)}</span>
                <span className="text-xs text-muted">· {fullName(sMap.get(r.dentistId), true)}</span>
                <StatusBadge def={prescriptionStatus[r.status]} />
                <Link to={`/prescriptions/${r.id}/print`} className="ml-auto text-xs font-medium text-teal-700 hover:underline">Stampa / PDF</Link>
              </div>
              <ul className="mt-2 space-y-1">
                {r.items.map((i) => (
                  <li key={i.id} className="text-[13px]"><span className="font-medium">{i.medicineName}</span> <span className="text-muted">— {i.dosage}, {i.frequency}, per {i.duration}{i.instructions ? `. ${i.instructions}` : ''}</span></li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/* ───────────── Fatturazione ───────────── */
function BillingTab({ patient }: { patient: Patient }) {
  const invoices = useInvoiceViews().filter((i) => i.patientId === patient.id).sort((a, b) => b.issueDate.localeCompare(a.issueDate))
  const payments = useDB((s) => s.payments).filter((p) => p.patientId === patient.id).sort((a, b) => b.date.localeCompare(a.date))
  const can = useCan()
  const navigate = useNavigate()
  const billed = invoices.filter((i) => i.status === 'issued').reduce((s, i) => s + i.totals.total, 0)
  const paid = payments.reduce((s, p) => s + p.amount, 0)
  const balance = invoices.reduce((s, i) => s + i.balance, 0)
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {[{ l: 'Totale fatturato', v: billed }, { l: 'Totale pagato', v: paid }, { l: 'Saldo da incassare', v: balance }].map((k) => (
          <Card key={k.l} className="p-4"><p className="text-xs text-muted">{k.l}</p><p className={cn('mt-1 font-display text-xl font-bold tabular', k.l.startsWith('Saldo') && k.v > 0 && 'text-warning-700')}>{formatEUR(k.v)}</p></Card>
        ))}
      </div>
      <Card>
        <CardHeader title="Fatture" actions={can('billing.manage') && <Button size="sm" variant="primary" icon={<FilePlus2 className="size-3.5" />} onClick={() => navigate(`/billing?new=1&patient=${patient.id}`)}>Crea fattura</Button>} />
        {invoices.length === 0 ? <EmptyState title="Nessuna fattura" /> : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead><tr className="border-b border-line bg-canvas/70 text-left text-[11.5px] tracking-wide text-muted uppercase"><th className="px-4 py-2.5">Numero</th><th className="px-4 py-2.5">Data</th><th className="px-4 py-2.5">Descrizione</th><th className="px-4 py-2.5 text-right">Totale</th><th className="px-4 py-2.5 text-right">Saldo</th><th className="px-4 py-2.5">Stato</th></tr></thead>
              <tbody>
                {invoices.slice(0, 30).map((i) => (
                  <tr key={i.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-canvas" onClick={() => navigate(`/billing/${i.id}`)}>
                    <td className="px-4 py-2.5 font-medium">{i.number || 'Bozza'}</td>
                    <td className="px-4 py-2.5 tabular">{formatDate(i.issueDate)}</td>
                    <td className="max-w-[260px] truncate px-4 py-2.5 text-muted">{i.lines.map((l) => l.description).join(', ')}</td>
                    <td className="px-4 py-2.5 text-right tabular">{formatEUR(i.totals.total)}</td>
                    <td className="px-4 py-2.5 text-right tabular">{formatEUR(i.balance)}</td>
                    <td className="px-4 py-2.5"><StatusBadge def={invoiceStatus[i.effectiveStatus]} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card>
        <CardHeader title="Storico pagamenti" />
        {payments.length === 0 ? <EmptyState title="Nessun pagamento registrato" /> : (
          <ul className="divide-y divide-line">
            {payments.slice(0, 30).map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-[13px]">
                <span className="w-24 tabular">{formatDate(p.date)}</span>
                <span className="flex-1 text-muted">{paymentMethod[p.method]}{p.reference ? ` · ${p.reference}` : ''}</span>
                <span className="font-medium tabular">{formatEUR(p.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

/* ───────────── Documenti ───────────── */
function DocumentsTab({ patient }: { patient: Patient }) {
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const sMap = useStaffMap()
  const all = useDB((s) => s.documents).filter((d) => d.patientId === patient.id).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
  // Controllo di accesso ai documenti: quelli riservati richiedono il permesso clinico
  const docs = all.filter((d) => !d.restricted || can('documents.view'))
  const hidden = all.length - docs.length
  const [filter, setFilter] = useState<'all' | DocumentType>('all')
  const [upload, setUpload] = useState<File | null>(null)
  const [type, setType] = useState<DocumentType>('xray')
  const [desc, setDesc] = useState('')
  const [restricted, setRestricted] = useState(true)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const list = filter === 'all' ? docs : docs.filter((d) => d.type === filter)

  const doUpload = async () => {
    if (!upload) return
    setBusy(true)
    try { await addDocument(patient.id, upload, type, desc, restricted); toast.success('Documento caricato', upload.name); setUpload(null); setDesc('') } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  const icon = (t: DocumentType) => (t === 'xray' || t === 'photo' ? <Image className="size-4" /> : <FileText className="size-4" />)

  return (
    <Card>
      <CardHeader
        title="Documenti"
        description="Radiografie, fotografie, consensi e referti"
        actions={can('documents.manage') && (
          <>
            <input ref={input} type="file" className="hidden" accept="image/*,application/pdf,.zip,.dcm" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setUpload(f); setType(f.type.startsWith('image/') ? 'xray' : 'medical') } e.target.value = '' }} />
            <Button size="sm" variant="primary" icon={<Upload className="size-3.5" />} onClick={() => input.current?.click()}>Carica documento</Button>
          </>
        )}
      />
      <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3">
        <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Tutti' }, ...(Object.keys(documentType) as DocumentType[]).map((k) => ({ value: k, label: documentType[k] }))]} />
      </div>
      {hidden > 0 && <div className="px-5 pt-4"><Callout>{hidden} documenti clinici riservati non sono visibili con il tuo ruolo.</Callout></div>}
      {list.length === 0 ? <EmptyState icon={<Paperclip className="size-5" />} title="Nessun documento" description="Carica radiografie, foto o consensi firmati." /> : (
        <ul className="grid gap-3 p-5 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((d) => {
            const url = sessionFiles.get(d.id)
            return (
              <li key={d.id} className="flex items-start gap-3 rounded-lg border border-line p-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary">{icon(d.type)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium" title={d.name}>{d.name}</p>
                  <p className="text-xs text-muted">{documentType[d.type]} · {fileSize(d.size)}</p>
                  <p className="text-xs text-subtle">{formatDate(d.uploadedAt)} · {fullName(sMap.get(d.uploadedBy))}</p>
                  {d.restricted && <Badge tone="violet" className="mt-1.5"><Lock className="size-3" />Riservato</Badge>}
                </div>
                <div className="flex flex-col gap-1">
                  {url ? (
                    <a href={url} target="_blank" rel="noreferrer" aria-label={`Apri ${d.name}`} title="Apri" className="grid size-8 place-items-center rounded-md text-muted hover:bg-canvas hover:text-ink"><Eye className="size-4" /></a>
                  ) : (
                    <IconButton size="sm" label="Anteprima non disponibile nella demo" onClick={() => toast.info('Anteprima non disponibile', 'Il prototipo conserva solo i dati del documento: i file caricati in questa sessione si possono aprire, quelli dimostrativi no.')}><Download className="size-4" /></IconButton>
                  )}
                  {can('documents.manage') && (
                    <IconButton size="sm" label="Elimina documento" onClick={async () => {
                      const r = await confirm({ title: 'Eliminare il documento?', description: `“${d.name}” verrà rimosso dalla scheda del paziente. L’operazione viene registrata nel registro attività.`, confirmLabel: 'Elimina documento' })
                      if (r.ok) { try { await removeDocument(d.id); toast.success('Documento eliminato') } catch (e) { toast.fromError(e) } }
                    }}><Trash2 className="size-4" /></IconButton>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <Modal open={!!upload} onClose={() => setUpload(null)} title="Carica documento" description={upload ? `${upload.name} · ${fileSize(upload.size)}` : ''}
        footer={<><Button onClick={() => setUpload(null)}>Annulla</Button><Button variant="primary" loading={busy} onClick={doUpload}>Carica</Button></>}>
        <div className="space-y-4">
          <Field label="Tipo di documento">{(p) => <Select {...p} value={type} onChange={(e) => setType(e.target.value as DocumentType)}>{(Object.keys(documentType) as DocumentType[]).map((k) => <option key={k} value={k}>{documentType[k]}</option>)}</Select>}</Field>
          <Field label="Descrizione">{(p) => <Input {...p} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="es. Endorale elemento 36 post-trattamento" />}</Field>
          <Checkbox checked={restricted} onChange={(e) => setRestricted(e.target.checked)} label="Documento clinico riservato" description="Visibile solo a chi ha accesso ai documenti clinici." />
          <Callout>Prototipo: il file resta in memoria solo per questa sessione del browser e non viene inviato ad alcun server.</Callout>
        </div>
      </Modal>
    </Card>
  )
}

/* ───────────── Note ───────────── */
function NotesTab({ patient }: { patient: Patient }) {
  const can = useCan()
  const notes = useDB((s) => s.clinicalNotes)
  const appts = useVisibleAppointments()
  const sMap = useStaffMap()
  const [open, setOpen] = useState(false)
  const internal = notes.filter((n) => n.patientId === patient.id && (n.kind === 'note' || n.kind === 'communication' || (n.kind === 'follow_up' && can('clinical.view'))))
  const followUps = notes.filter((n) => n.patientId === patient.id && n.followUpInstructions && can('clinical.view')).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
  const comms = appts.filter((a) => a.patientId === patient.id).flatMap((a) => a.communications.map((c) => ({ ...c, appt: a }))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20)
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <Card>
        <CardHeader title="Note interne" description="Note amministrative, follow-up e comunicazioni con il paziente" actions={(can('patients.edit') || can('clinical.edit')) && <Button size="sm" variant="primary" icon={<NotebookPen className="size-3.5" />} onClick={() => setOpen(true)}>Aggiungi nota</Button>} />
        <CardBody><NotesTimeline notes={internal} empty="Nessuna nota interna" /></CardBody>
      </Card>
      <div className="space-y-4">
        {followUps.length > 0 && (
          <Card>
            <CardHeader title="Istruzioni di follow-up" />
            <ul className="divide-y divide-line">
              {followUps.map((n) => <li key={n.id} className="px-5 py-3 text-[13px]"><p>{n.followUpInstructions}</p><p className="mt-0.5 text-xs text-muted">{n.title} · {formatDate(n.createdAt)}</p></li>)}
            </ul>
          </Card>
        )}
        <Card>
          <CardHeader title="Storico comunicazioni" icon={<MessageSquare className="size-4" />} description="Messaggi preparati per gli appuntamenti" />
          {comms.length === 0 ? <EmptyState title="Nessuna comunicazione" /> : (
            <ul className="divide-y divide-line">
              {comms.map((c) => (
                <li key={c.id} className="px-5 py-3 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{communicationKind[c.kind]}</span>
                    <StatusBadge def={communicationStatus[c.status]} />
                  </div>
                  <p className="text-xs text-muted">{communicationChannel[c.channel]} · app. del {formatDateLong(c.appt.start)}</p>
                  <p className="text-xs text-subtle">{formatDateTime(c.handledAt ?? c.createdAt)}{c.handledBy ? ` · ${fullName(sMap.get(c.handledBy))}` : ''}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <ClinicalNoteModal open={open} onClose={() => setOpen(false)} patientId={patient.id} defaultKind="note" />
    </div>
  )
}
