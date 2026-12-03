/**
 * Servizi clinici: pazienti, appuntamenti, cartella clinica, trattamenti, prescrizioni.
 * Interfaccia asincrona: in produzione ogni funzione diventa una chiamata API (stessa firma).
 */
import type {
  Appointment, AppointmentStatus, AppointmentType, ClinicalNote, ClinicalNoteKind, Communication, CommunicationChannel,
  CommunicationKind, Consent, DocumentType, Patient, PatientDocument, PlanItem, PlanStatus, Prescription, PrescriptionItem,
  ToothCondition, ToothRecord, Treatment, TreatmentCategory,
} from '@/types'
import { db } from '@/store/db'
import { audit, latency, notify, requirePerm, ValidationError, can, currentUser } from './context'
import { findConflicts, fullName, visiblePatientIds } from './derived'
import { nextCode, uid } from '@/utils/id'
import { appointmentStatus, toothCondition } from '@/lib/labels'
import { combine, toISODate } from '@/utils/date'
import { formatDateLong, formatTime } from '@/utils/format'

const nowISO = () => new Date().toISOString()

/** Verifica che l'utente possa accedere al paziente (controllo a livello dati) */
function assertPatientAccess(patientId: string) {
  const cu = requirePerm('patients.view')
  const s = db()
  const vis = visiblePatientIds(s.patients, s.appointments, cu.staff.id, cu.permissions.has('patients.viewAll'))
  if (vis && !vis.has(patientId)) throw new ValidationError('Non hai accesso a questo paziente.')
  return cu
}

/* ═════════════ PAZIENTI ═════════════ */

export type PatientInput = Omit<Patient, 'id' | 'code' | 'registeredAt' | 'status' | 'consents' | 'alerts' | 'archivedAt'> & {
  alerts?: string[]
  consents?: Consent[]
}

export async function createPatient(input: PatientInput) {
  const cu = requirePerm('patients.create')
  await latency()
  const s = db()
  const dup = s.patients.find((p) => p.firstName.toLowerCase() === input.firstName.toLowerCase() && p.lastName.toLowerCase() === input.lastName.toLowerCase() && p.dob === input.dob)
  if (dup) throw new ValidationError(`Esiste già un paziente con questi dati (${dup.code}).`)
  const patient: Patient = {
    ...input,
    alerts: input.alerts ?? [],
    id: uid('pat'),
    code: nextCode('PAZ', s.patients),
    registeredAt: toISODate(new Date()),
    status: 'active',
    consents: (input.consents ?? []).map((c) => ({ ...c, recordedBy: cu.staff.id })),
  }
  s.commit({ patients: [...s.patients, patient] })
  audit({ action: 'Paziente registrato', module: 'Pazienti', recordId: patient.id, recordLabel: fullName(patient) })
  notify('patient_new', 'Nuovo paziente registrato', `${fullName(patient)} è stato registrato da ${fullName(cu.staff)}.`, `/patients/${patient.id}`)
  return patient
}

export async function updatePatient(id: string, patch: Partial<Patient>) {
  requirePerm('patients.edit')
  assertPatientAccess(id)
  await latency()
  const s = db()
  const prev = s.patients.find((p) => p.id === id)
  if (!prev) throw new ValidationError('Paziente non trovato.')
  // Modificare i dati sanitari dell'anagrafica richiede l'accesso clinico
  const clinicalKeys: (keyof Patient)[] = ['allergies', 'conditions', 'medications', 'surgeries', 'medicalHistory', 'alerts']
  const clinicalChanged = clinicalKeys.some((k) => k in patch && JSON.stringify(patch[k]) !== JSON.stringify(prev[k]))
  if (clinicalChanged && !can('clinical.view')) requirePerm('clinical.edit')
  const next = { ...prev, ...patch, id: prev.id, code: prev.code }
  s.commit({ patients: s.patients.map((p) => (p.id === id ? next : p)) })
  const changed = Object.keys(patch).filter((k) => JSON.stringify((patch as Record<string, unknown>)[k]) !== JSON.stringify((prev as Record<string, unknown>)[k]))
  audit({ action: 'Anagrafica modificata', module: 'Pazienti', recordId: id, recordLabel: fullName(next), details: changed.length ? `Campi: ${changed.join(', ')}` : undefined })
  return next
}

export async function setPatientStatus(id: string, status: Patient['status']) {
  requirePerm('patients.archive')
  await latency()
  const s = db()
  const p = s.patients.find((x) => x.id === id)
  if (!p) throw new ValidationError('Paziente non trovato.')
  if (status === 'archived') {
    const future = s.appointments.filter((a) => a.patientId === id && a.start > nowISO() && ['scheduled', 'confirmed'].includes(a.status))
    if (future.length) throw new ValidationError(`Il paziente ha ${future.length} appuntamenti futuri: annullali prima di archiviare.`)
  }
  s.commit({ patients: s.patients.map((x) => (x.id === id ? { ...x, status, archivedAt: status === 'archived' ? toISODate(new Date()) : undefined } : x)) })
  audit({ action: status === 'archived' ? 'Paziente archiviato' : 'Paziente riattivato', module: 'Pazienti', recordId: id, recordLabel: fullName(p) })
}

export async function setConsent(patientId: string, type: Consent['type'], granted: boolean) {
  const cu = requirePerm('patients.edit')
  await latency(120)
  const s = db()
  const p = s.patients.find((x) => x.id === patientId)!
  const consents = [...p.consents.filter((c) => c.type !== type), { type, granted, date: toISODate(new Date()), recordedBy: cu.staff.id }]
  s.commit({ patients: s.patients.map((x) => (x.id === patientId ? { ...x, consents } : x)) })
  audit({ action: granted ? 'Consenso registrato' : 'Consenso revocato', module: 'Privacy', recordId: patientId, recordLabel: fullName(p), details: type })
}

/** Registra l'accesso alla cartella clinica (tracciabilità degli accessi ai dati sanitari) */
const viewedThisSession = new Set<string>()
export function logClinicalAccess(patientId: string) {
  if (viewedThisSession.has(patientId) || !can('clinical.view')) return
  viewedThisSession.add(patientId)
  const p = db().patients.find((x) => x.id === patientId)
  if (p) audit({ action: 'Cartella clinica consultata', module: 'Cartella clinica', recordId: patientId, recordLabel: fullName(p) })
}

/* ───── Documenti (prototipo: solo metadati; il file resta in memoria per la sessione) ───── */

export const sessionFiles = new Map<string, string>()

export async function addDocument(patientId: string, file: File, type: DocumentType, description: string, restricted: boolean) {
  const cu = requirePerm('documents.manage')
  assertPatientAccess(patientId)
  if (file.size > 25 * 1024 * 1024) throw new ValidationError('Il file supera i 25 MB.')
  await latency(400)
  const s = db()
  const doc: PatientDocument = { id: uid('doc'), patientId, type, name: file.name, size: file.size, mime: file.type || 'application/octet-stream', uploadedAt: nowISO(), uploadedBy: cu.staff.id, restricted, description }
  sessionFiles.set(doc.id, URL.createObjectURL(file))
  s.commit({ documents: [doc, ...s.documents] })
  audit({ action: 'Documento caricato', module: 'Documenti', recordId: patientId, recordLabel: file.name })
  return doc
}

export async function removeDocument(id: string) {
  requirePerm('documents.manage')
  await latency()
  const s = db()
  const d = s.documents.find((x) => x.id === id)
  if (!d) return
  s.commit({ documents: s.documents.filter((x) => x.id !== id) })
  audit({ action: 'Documento eliminato', module: 'Documenti', recordId: d.patientId, recordLabel: d.name })
}

/* ═════════════ APPUNTAMENTI ═════════════ */

export type AppointmentInput = {
  patientId: string
  dentistId: string
  treatmentId?: string
  roomId: string
  date: string
  startTime: string
  endTime: string
  type: AppointmentType
  status: AppointmentStatus
  notes: string
}

function renderTemplate(tpl: string, a: Pick<Appointment, 'patientId' | 'dentistId' | 'start'>) {
  const s = db()
  const p = s.patients.find((x) => x.id === a.patientId)
  const d = s.staff.find((x) => x.id === a.dentistId)
  return tpl
    .replace(/\{paziente\}/g, p ? `${p.firstName} ${p.lastName}` : '')
    .replace(/\{data\}/g, formatDateLong(a.start))
    .replace(/\{ora\}/g, formatTime(a.start))
    .replace(/\{medico\}/g, fullName(d, true))
}

export function communicationText(kind: CommunicationKind, a: Pick<Appointment, 'patientId' | 'dentistId' | 'start'>) {
  const t = db().settings.appointments
  switch (kind) {
    case 'confirmation': return renderTemplate(t.confirmationTemplate, a)
    case 'reminder': return renderTemplate(t.reminderTemplate, a)
    case 'reschedule': return renderTemplate('Gentile {paziente}, il suo appuntamento presso lo Studio Dentistico Zamora è stato spostato a {data} alle {ora} con {medico}. Per qualsiasi necessità ci chiami allo 02 3673 6916.', a)
    case 'cancellation': return renderTemplate('Gentile {paziente}, le confermiamo l’annullamento dell’appuntamento del {data} alle {ora}. Ci contatti per fissare una nuova data.', a)
    case 'follow_up': return renderTemplate('Gentile {paziente}, è il momento del controllo periodico presso lo Studio Dentistico Zamora. Ci contatti per fissare un appuntamento.', a)
  }
}

function pendingComm(kind: CommunicationKind, a: Pick<Appointment, 'patientId' | 'dentistId' | 'start'>): Communication[] {
  const s = db()
  const p = s.patients.find((x) => x.id === a.patientId)
  const consent = p?.consents.find((c) => c.type === 'comunicazioni')?.granted
  if (!consent) return []
  const channel: CommunicationChannel = s.settings.appointments.reminderChannels[0] ?? 'whatsapp'
  return [{ id: uid('com'), kind, channel, status: 'pending', createdAt: nowISO(), body: communicationText(kind, a) }]
}

function validateAppointment(input: AppointmentInput, excludeId?: string) {
  const s = db()
  if (!s.patients.some((p) => p.id === input.patientId)) throw new ValidationError('Seleziona un paziente.')
  const dentist = s.staff.find((x) => x.id === input.dentistId && x.bookable)
  if (!dentist) throw new ValidationError('Seleziona un medico.')
  if (!s.rooms.some((r) => r.id === input.roomId)) throw new ValidationError('Seleziona una sala.')
  const start = combine(input.date, input.startTime)
  const end = combine(input.date, input.endTime)
  if (new Date(end) <= new Date(start)) throw new ValidationError('L’orario di fine deve essere successivo all’inizio.')
  const conflicts = findConflicts(s.appointments, { id: excludeId, start, end, dentistId: input.dentistId, roomId: input.roomId, patientId: input.patientId })
  if (conflicts.length) {
    const c = conflicts[0]
    const who = c.kind === 'dentist' ? `${fullName(dentist, true)} ha già un appuntamento` : c.kind === 'room' ? `La sala è già occupata` : 'Il paziente ha già un appuntamento'
    throw new ValidationError(`${who} dalle ${formatTime(c.appointment.start)} alle ${formatTime(c.appointment.end)}.`)
  }
  return { start, end, dentist }
}

export async function createAppointment(input: AppointmentInput) {
  const cu = requirePerm('appointments.manage')
  const { start, end, dentist } = validateAppointment(input)
  await latency()
  const s = db()
  const a: Appointment = {
    id: uid('apt'), code: nextCode('APP', s.appointments, 5), patientId: input.patientId, dentistId: input.dentistId, treatmentId: input.treatmentId || undefined,
    roomId: input.roomId, start, end, type: input.type, status: input.status, notes: input.notes, createdAt: nowISO(), createdBy: cu.staff.id,
    communications: [],
  }
  a.communications = pendingComm('confirmation', a)
  s.commit({ appointments: [...s.appointments, a] })
  const p = s.patients.find((x) => x.id === a.patientId)
  audit({ action: 'Appuntamento creato', module: 'Appuntamenti', recordId: a.id, recordLabel: `${a.code} · ${fullName(p)}` })
  notify('appointment_new', 'Nuovo appuntamento', `${fullName(p)} — ${formatDateLong(start)} alle ${formatTime(start)} con ${fullName(dentist, true)}.`, `/appointments?open=${a.id}`)
  return a
}

export async function updateAppointment(id: string, input: AppointmentInput) {
  requirePerm('appointments.manage')
  const s0 = db()
  const prev = s0.appointments.find((a) => a.id === id)
  if (!prev) throw new ValidationError('Appuntamento non trovato.')
  if (['completed', 'cancelled', 'no_show'].includes(prev.status)) throw new ValidationError('Un appuntamento concluso non può essere modificato.')
  const { start, end } = validateAppointment(input, id)
  await latency()
  const s = db()
  const moved = prev.start !== start || prev.dentistId !== input.dentistId
  const next: Appointment = {
    ...prev, patientId: input.patientId, dentistId: input.dentistId, treatmentId: input.treatmentId || undefined, roomId: input.roomId,
    start, end, type: input.type, status: input.status, notes: input.notes,
    rescheduledFrom: moved ? prev.start : prev.rescheduledFrom,
  }
  if (moved) next.communications = [...prev.communications.filter((c) => c.status !== 'pending'), ...pendingComm('reschedule', next)]
  s.commit({ appointments: s.appointments.map((a) => (a.id === id ? next : a)) })
  audit({ action: moved ? 'Appuntamento spostato' : 'Appuntamento modificato', module: 'Appuntamenti', recordId: id, recordLabel: next.code, details: moved ? `Da ${formatDateLong(prev.start)} ${formatTime(prev.start)}` : undefined })
  return next
}

/** Spostamento rapido (trascinamento in agenda) mantenendo la durata */
export async function rescheduleAppointment(id: string, newStart: Date, dentistId?: string, roomId?: string) {
  const a = db().appointments.find((x) => x.id === id)
  if (!a) throw new ValidationError('Appuntamento non trovato.')
  const dur = new Date(a.end).getTime() - new Date(a.start).getTime()
  const newEnd = new Date(newStart.getTime() + dur)
  const pad = (n: number) => String(n).padStart(2, '0')
  return updateAppointment(id, {
    patientId: a.patientId, dentistId: dentistId ?? a.dentistId, treatmentId: a.treatmentId, roomId: roomId ?? a.roomId,
    date: toISODate(newStart), startTime: `${pad(newStart.getHours())}:${pad(newStart.getMinutes())}`, endTime: `${pad(newEnd.getHours())}:${pad(newEnd.getMinutes())}`,
    type: a.type, status: a.status === 'confirmed' ? 'scheduled' : a.status, notes: a.notes,
  })
}

const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  scheduled: ['confirmed', 'checked_in', 'cancelled', 'no_show'],
  confirmed: ['checked_in', 'cancelled', 'no_show', 'scheduled'],
  checked_in: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: ['scheduled'],
  no_show: [],
}
export const allowedTransitions = (s: AppointmentStatus) => TRANSITIONS[s]

export async function setAppointmentStatus(id: string, status: AppointmentStatus, reason?: string) {
  requirePerm('appointments.manage')
  await latency(160)
  const s = db()
  const a = s.appointments.find((x) => x.id === id)
  if (!a) throw new ValidationError('Appuntamento non trovato.')
  if (!TRANSITIONS[a.status].includes(status)) throw new ValidationError(`Passaggio non consentito: ${appointmentStatus[a.status].label} → ${appointmentStatus[status].label}.`)
  if (['checked_in', 'in_progress', 'completed', 'no_show'].includes(status) && toISODate(new Date(a.start)) > toISODate(new Date())) throw new ValidationError('L’appuntamento è in una data futura: arrivo, visita e completamento si registrano il giorno stesso.')
  if (status === 'scheduled' && a.status === 'cancelled') {
    const conflicts = findConflicts(s.appointments, a)
    if (conflicts.length) throw new ValidationError('L’orario originale non è più libero: crea un nuovo appuntamento.')
  }
  const t = nowISO()
  const next: Appointment = { ...a, status }
  if (status === 'checked_in') next.checkedInAt = t
  if (status === 'in_progress') next.startedAt = t
  if (status === 'completed') next.completedAt = t
  if (status === 'cancelled') {
    next.cancelledAt = t
    next.cancelReason = reason || 'Non specificato'
    next.communications = [...a.communications.filter((c) => c.status !== 'pending'), ...pendingComm('cancellation', a)]
  }
  if (status === 'scheduled') { next.cancelledAt = undefined; next.cancelReason = undefined }
  s.commit({ appointments: s.appointments.map((x) => (x.id === id ? next : x)) })
  const p = s.patients.find((x) => x.id === a.patientId)
  audit({ action: `Stato appuntamento: ${appointmentStatus[status].label}`, module: 'Appuntamenti', recordId: id, recordLabel: `${a.code} · ${fullName(p)}`, details: reason })
  if (status === 'cancelled') notify('appointment_cancelled', 'Appuntamento annullato', `${fullName(p)} — ${formatDateLong(a.start)} alle ${formatTime(a.start)}. Motivo: ${next.cancelReason}.`, `/appointments?open=${id}`)
  return next
}

/** Prepara una comunicazione (anteprima). NON viene inviata: nessun provider collegato. */
export async function prepareCommunication(appointmentId: string, kind: CommunicationKind, channel: CommunicationChannel) {
  requirePerm('appointments.manage')
  await latency(100)
  const s = db()
  const a = s.appointments.find((x) => x.id === appointmentId)!
  const c: Communication = { id: uid('com'), kind, channel, status: 'pending', createdAt: nowISO(), body: communicationText(kind, a) }
  s.commit({ appointments: s.appointments.map((x) => (x.id === appointmentId ? { ...x, communications: [...x.communications, c] } : x)) })
  return c
}

export async function markCommunication(appointmentId: string, commId: string, status: Communication['status'], channel?: CommunicationChannel) {
  const cu = requirePerm('appointments.manage')
  const s = db()
  s.commit({
    appointments: s.appointments.map((x) => x.id === appointmentId
      ? { ...x, communications: x.communications.map((c) => (c.id === commId ? { ...c, status, channel: channel ?? c.channel, handledAt: nowISO(), handledBy: cu.staff.id } : c)) }
      : x),
  })
  audit({ action: status === 'opened_manually' ? 'Comunicazione aperta manualmente' : 'Comunicazione non inviata', module: 'Comunicazioni', recordId: appointmentId })
}

/* ═════════════ CARTELLA CLINICA ═════════════ */

export async function recordTooth(patientId: string, tooth: number, condition: ToothCondition, note: string, surfaces?: string) {
  const cu = requirePerm('clinical.edit')
  assertPatientAccess(patientId)
  await latency(150)
  const s = db()
  const r: ToothRecord = { id: uid('tth'), patientId, tooth, condition, note, surfaces, recordedAt: nowISO(), recordedBy: cu.staff.id }
  s.commit({ toothRecords: [...s.toothRecords, r] })
  audit({ action: 'Odontogramma aggiornato', module: 'Cartella clinica', recordId: patientId, details: `Elemento ${tooth}: ${toothCondition[condition].label}` })
  return r
}

export type ClinicalNoteInput = { patientId: string; kind: ClinicalNoteKind; title: string; body: string; teeth: number[]; appointmentId?: string; treatmentId?: string; followUpInstructions?: string; documentIds?: string[] }

export async function addClinicalNote(input: ClinicalNoteInput) {
  const cu = (input.kind === 'communication' || input.kind === 'note') && !can('clinical.edit') ? requirePerm('patients.edit') : requirePerm('clinical.edit')
  assertPatientAccess(input.patientId)
  if (!input.title.trim() || !input.body.trim()) throw new ValidationError('Titolo e descrizione sono obbligatori.')
  await latency()
  const s = db()
  const n: ClinicalNote = { id: uid('cn'), authorId: cu.staff.id, createdAt: nowISO(), documentIds: input.documentIds ?? [], ...input }
  s.commit({ clinicalNotes: [...s.clinicalNotes, n] })
  audit({ action: 'Nota clinica registrata', module: 'Cartella clinica', recordId: input.patientId, details: input.title })
  return n
}

/* ───── Piani di cura ───── */

export async function createPlanItem(input: { patientId: string; treatmentId: string; tooth?: number; estimatedCost: number; dentistId: string; notes: string; status?: PlanStatus }) {
  requirePerm('plans.manage')
  assertPatientAccess(input.patientId)
  await latency()
  const s = db()
  const p: PlanItem = { id: uid('pl'), status: input.status ?? 'proposed', createdAt: nowISO(), updatedAt: nowISO(), ...input }
  s.commit({ planItems: [...s.planItems, p] })
  const tr = s.treatments.find((t) => t.id === input.treatmentId)
  audit({ action: 'Trattamento proposto', module: 'Piani di cura', recordId: input.patientId, details: `${tr?.name}${input.tooth ? ` (el. ${input.tooth})` : ''}` })
  return p
}

const PLAN_FLOW: Record<PlanStatus, PlanStatus[]> = {
  proposed: ['awaiting_approval', 'approved', 'cancelled'],
  awaiting_approval: ['approved', 'cancelled', 'proposed'],
  approved: ['in_progress', 'cancelled'],
  in_progress: ['cancelled'],
  completed: [],
  cancelled: ['proposed'],
}
export const planTransitions = (s: PlanStatus) => PLAN_FLOW[s]

export async function setPlanStatus(id: string, status: PlanStatus) {
  requirePerm('plans.manage')
  if (status === 'completed') throw new ValidationError('Per completare un trattamento registra la procedura eseguita.')
  await latency(140)
  const s = db()
  const p = s.planItems.find((x) => x.id === id)!
  if (!PLAN_FLOW[p.status].includes(status)) throw new ValidationError('Passaggio di stato non consentito.')
  s.commit({ planItems: s.planItems.map((x) => (x.id === id ? { ...x, status, updatedAt: nowISO() } : x)) })
  audit({ action: 'Stato piano di cura aggiornato', module: 'Piani di cura', recordId: p.patientId, details: `${p.status} → ${status}` })
}

/**
 * Completamento ESPLICITO: richiede la registrazione della procedura eseguita (nota clinica di tipo "procedure").
 * Un trattamento pianificato non diventa mai "completato" automaticamente.
 */
export async function completePlanItem(id: string, procedure: { body: string; appointmentId?: string; followUpInstructions?: string; resultingCondition?: ToothCondition }) {
  const cu = requirePerm('clinical.edit', 'plans.manage')
  const s0 = db()
  const p = s0.planItems.find((x) => x.id === id)
  if (!p) throw new ValidationError('Trattamento non trovato.')
  if (!['approved', 'in_progress'].includes(p.status)) throw new ValidationError('Solo i trattamenti approvati o in corso possono essere completati.')
  if (!procedure.body.trim()) throw new ValidationError('Descrivi la procedura eseguita.')
  const tr = s0.treatments.find((t) => t.id === p.treatmentId)
  const note = await addClinicalNote({ patientId: p.patientId, kind: 'procedure', title: `${tr?.name ?? 'Procedura'}${p.tooth ? ` — elemento ${p.tooth}` : ''}`, body: procedure.body, teeth: p.tooth ? [p.tooth] : [], appointmentId: procedure.appointmentId, treatmentId: p.treatmentId, followUpInstructions: procedure.followUpInstructions })
  if (p.tooth && procedure.resultingCondition) await recordTooth(p.patientId, p.tooth, procedure.resultingCondition, `Dopo ${tr?.name.toLowerCase()}.`)
  const s = db()
  s.commit({ planItems: s.planItems.map((x) => (x.id === id ? { ...x, status: 'completed', completedAt: nowISO(), updatedAt: nowISO(), procedureNoteId: note.id } : x)) })
  audit({ action: 'Trattamento completato', module: 'Piani di cura', recordId: p.patientId, details: `${tr?.name} — registrato da ${fullName(cu.staff)}` })
}

/* ═════════════ LISTINO TRATTAMENTI ═════════════ */

export async function saveTreatment(input: Omit<Treatment, 'id' | 'code'> & { id?: string }) {
  requirePerm('treatments.manage')
  if (!input.name.trim()) throw new ValidationError('Il nome è obbligatorio.')
  if (input.price < 0 || input.duration <= 0) throw new ValidationError('Prezzo e durata devono essere positivi.')
  await latency()
  const s = db()
  if (input.id) {
    s.commit({ treatments: s.treatments.map((t) => (t.id === input.id ? { ...t, ...input, id: t.id, code: t.code } : t)) })
    audit({ action: 'Trattamento modificato', module: 'Trattamenti', recordId: input.id, recordLabel: input.name })
  } else {
    const t: Treatment = { ...input, id: uid('tr'), code: nextCode('TRT', s.treatments, 3) }
    s.commit({ treatments: [...s.treatments, t] })
    audit({ action: 'Trattamento creato', module: 'Trattamenti', recordId: t.id, recordLabel: t.name })
  }
}

export async function saveCategory(input: Omit<TreatmentCategory, 'id'> & { id?: string }) {
  requirePerm('treatments.manage')
  if (!input.name.trim()) throw new ValidationError('Il nome è obbligatorio.')
  await latency(150)
  const s = db()
  if (input.id) s.commit({ treatmentCategories: s.treatmentCategories.map((c) => (c.id === input.id ? { ...c, ...input, id: c.id } : c)) })
  else s.commit({ treatmentCategories: [...s.treatmentCategories, { ...input, id: uid('cat') }] })
  audit({ action: input.id ? 'Categoria modificata' : 'Categoria creata', module: 'Trattamenti', recordLabel: input.name })
}

export async function deleteCategory(id: string) {
  requirePerm('treatments.manage')
  const s = db()
  if (s.treatments.some((t) => t.categoryId === id)) throw new ValidationError('La categoria contiene trattamenti: spostali o disattiva la categoria.')
  await latency(150)
  const c = s.treatmentCategories.find((x) => x.id === id)
  s.commit({ treatmentCategories: s.treatmentCategories.filter((x) => x.id !== id) })
  audit({ action: 'Categoria eliminata', module: 'Trattamenti', recordLabel: c?.name })
}

/* ═════════════ PRESCRIZIONI ═════════════ */

export type PrescriptionInput = { patientId: string; items: Omit<PrescriptionItem, 'id'>[]; date: string; notes: string }

function assertPrescriber() {
  const cu = requirePerm('prescriptions.manage')
  if (!cu.staff.bookable) throw new ValidationError('Solo un odontoiatra può redigere prescrizioni.')
  return cu
}

function validateRx(input: PrescriptionInput) {
  if (!input.items.length) throw new ValidationError('Aggiungi almeno un farmaco.')
  for (const it of input.items) {
    if (!it.medicineName.trim() || !it.dosage.trim() || !it.frequency.trim() || !it.duration.trim())
      throw new ValidationError('Per ogni farmaco indica nome, dose, frequenza e durata.')
  }
}

export async function savePrescription(input: PrescriptionInput, opts: { id?: string; sign: boolean }) {
  const cu = assertPrescriber()
  assertPatientAccess(input.patientId)
  validateRx(input)
  await latency()
  const s = db()
  const items = input.items.map((i) => ({ ...i, id: uid('rxi') }))
  let rx: Prescription
  if (opts.id) {
    const prev = s.prescriptions.find((x) => x.id === opts.id)!
    if (prev.status !== 'draft') throw new ValidationError('Solo le bozze possono essere modificate.')
    if (prev.dentistId !== cu.staff.id) throw new ValidationError('Solo il medico prescrittore può modificare la bozza.')
    rx = { ...prev, ...input, items, status: opts.sign ? 'active' : 'draft', approvedAt: opts.sign ? nowISO() : undefined }
    s.commit({ prescriptions: s.prescriptions.map((x) => (x.id === opts.id ? rx : x)) })
  } else {
    rx = { id: uid('rx'), code: nextCode('RIC', s.prescriptions), dentistId: cu.staff.id, createdAt: nowISO(), ...input, items, status: opts.sign ? 'active' : 'draft', approvedAt: opts.sign ? nowISO() : undefined }
    s.commit({ prescriptions: [rx, ...s.prescriptions] })
  }
  const p = s.patients.find((x) => x.id === input.patientId)
  audit({ action: opts.sign ? 'Prescrizione firmata' : 'Bozza prescrizione salvata', module: 'Prescrizioni', recordId: rx.id, recordLabel: `${rx.code} · ${fullName(p)}` })
  return rx
}

export async function setPrescriptionStatus(id: string, status: 'completed' | 'cancelled') {
  const cu = assertPrescriber()
  await latency(140)
  const s = db()
  const rx = s.prescriptions.find((x) => x.id === id)!
  if (rx.dentistId !== cu.staff.id && cu.role.id !== 'super_admin') throw new ValidationError('Solo il medico prescrittore può modificare questa prescrizione.')
  s.commit({ prescriptions: s.prescriptions.map((x) => (x.id === id ? { ...x, status } : x)) })
  audit({ action: status === 'completed' ? 'Prescrizione conclusa' : 'Prescrizione annullata', module: 'Prescrizioni', recordId: id, recordLabel: rx.code })
}

export function myStaffId() {
  return currentUser()?.staff.id
}
