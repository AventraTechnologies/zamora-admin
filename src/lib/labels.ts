import type {
  AppointmentStatus, AppointmentType, CommunicationChannel, CommunicationKind, CommunicationStatus,
  ClinicalNoteKind, DocumentType, EquipmentStatus, ExpenseCategory, Gender, InvoiceStatus, LeaveStatus,
  LeaveType, MovementType, NotificationCategory, PatientStatus, PaymentMethod, PlanStatus, POStatus,
  PrescriptionStatus, StaffStatus, ToothCondition, ConsentType,
} from '@/types'

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'teal' | 'primary' | 'violet'
export type LabelDef = { label: string; tone: Tone }

export const appointmentStatus: Record<AppointmentStatus, LabelDef & { color: string }> = {
  scheduled: { label: 'Programmato', tone: 'info', color: '#2563eb' },
  confirmed: { label: 'Confermato', tone: 'teal', color: '#2a9d8f' },
  checked_in: { label: 'In sala d’attesa', tone: 'violet', color: '#7c3aed' },
  in_progress: { label: 'In corso', tone: 'warning', color: '#f59e0b' },
  completed: { label: 'Completato', tone: 'success', color: '#16a34a' },
  cancelled: { label: 'Annullato', tone: 'neutral', color: '#94a3b8' },
  no_show: { label: 'Non presentato', tone: 'danger', color: '#dc2626' },
}

export const appointmentType: Record<AppointmentType, string> = {
  prima_visita: 'Prima visita',
  controllo: 'Controllo',
  trattamento: 'Trattamento',
  igiene: 'Igiene',
  urgenza: 'Urgenza',
  follow_up: 'Follow-up',
}

export const patientStatus: Record<PatientStatus, LabelDef> = {
  active: { label: 'Attivo', tone: 'success' },
  inactive: { label: 'Inattivo', tone: 'neutral' },
  archived: { label: 'Archiviato', tone: 'warning' },
}

export const gender: Record<Gender, string> = { F: 'Femmina', M: 'Maschio', X: 'Altro / non specificato' }

export const planStatus: Record<PlanStatus, LabelDef> = {
  proposed: { label: 'Proposto', tone: 'info' },
  awaiting_approval: { label: 'In attesa di approvazione', tone: 'warning' },
  approved: { label: 'Approvato', tone: 'teal' },
  in_progress: { label: 'In corso', tone: 'violet' },
  completed: { label: 'Completato', tone: 'success' },
  cancelled: { label: 'Annullato', tone: 'neutral' },
}

export const toothCondition: Record<ToothCondition, { label: string; color: string; fill: string; short: string }> = {
  healthy: { label: 'Sano', color: '#16a34a', fill: '#ffffff', short: '' },
  caries: { label: 'Carie', color: '#dc2626', fill: '#fee2e2', short: 'C' },
  filled: { label: 'Otturato', color: '#2563eb', fill: '#dbeafe', short: 'O' },
  crown: { label: 'Corona', color: '#b45309', fill: '#fef3c7', short: 'CR' },
  root_canal: { label: 'Devitalizzato', color: '#7c3aed', fill: '#ede9fe', short: 'E' },
  missing: { label: 'Mancante', color: '#94a3b8', fill: '#f1f5f9', short: '×' },
  extraction_required: { label: 'Da estrarre', color: '#be123c', fill: '#ffe4e6', short: 'X' },
  implant: { label: 'Impianto', color: '#0e7490', fill: '#cffafe', short: 'I' },
  bridge: { label: 'Ponte', color: '#a16207', fill: '#fef9c3', short: 'P' },
}

export const clinicalNoteKind: Record<ClinicalNoteKind, LabelDef & { hint: string }> = {
  examination: { label: 'Esame obiettivo', tone: 'info', hint: 'Osservazione registrata' },
  diagnosis: { label: 'Diagnosi', tone: 'violet', hint: 'Osservazione registrata' },
  procedure: { label: 'Procedura eseguita', tone: 'success', hint: 'Prestazione completata' },
  observation: { label: 'Osservazione', tone: 'info', hint: 'Osservazione registrata' },
  follow_up: { label: 'Follow-up', tone: 'teal', hint: 'Istruzioni di controllo' },
  note: { label: 'Nota interna', tone: 'neutral', hint: 'Nota interna' },
  communication: { label: 'Comunicazione', tone: 'primary', hint: 'Contatto con il paziente' },
}

export const documentType: Record<DocumentType, string> = {
  xray: 'Radiografia',
  photo: 'Foto intraorale',
  medical: 'Documento medico',
  consent: 'Consenso firmato',
  other: 'Altro',
}

export const consentType: Record<ConsentType, string> = {
  privacy: 'Informativa privacy (art. 13 GDPR)',
  trattamento_dati_sanitari: 'Trattamento dati sanitari',
  comunicazioni: 'Promemoria e comunicazioni',
  consenso_informato: 'Consenso informato alle cure',
}

export const prescriptionStatus: Record<PrescriptionStatus, LabelDef> = {
  draft: { label: 'Bozza', tone: 'neutral' },
  active: { label: 'Attiva', tone: 'teal' },
  completed: { label: 'Conclusa', tone: 'success' },
  cancelled: { label: 'Annullata', tone: 'danger' },
}

export const staffStatus: Record<StaffStatus, LabelDef> = {
  active: { label: 'In servizio', tone: 'success' },
  on_leave: { label: 'In assenza', tone: 'warning' },
  inactive: { label: 'Non attivo', tone: 'neutral' },
}

export const leaveType: Record<LeaveType, string> = {
  ferie: 'Ferie',
  malattia: 'Malattia',
  permesso: 'Permesso',
  formazione: 'Formazione',
}

export const leaveStatus: Record<LeaveStatus, LabelDef> = {
  pending: { label: 'Da approvare', tone: 'warning' },
  approved: { label: 'Approvata', tone: 'success' },
  rejected: { label: 'Rifiutata', tone: 'danger' },
}

export const movementType: Record<MovementType, LabelDef> = {
  in: { label: 'Carico', tone: 'success' },
  out: { label: 'Scarico', tone: 'warning' },
  adjustment: { label: 'Rettifica', tone: 'info' },
}

export const poStatus: Record<POStatus, LabelDef> = {
  draft: { label: 'Bozza', tone: 'neutral' },
  pending: { label: 'In attesa', tone: 'warning' },
  approved: { label: 'Approvato', tone: 'info' },
  ordered: { label: 'Ordinato', tone: 'primary' },
  partially_received: { label: 'Ricevuto in parte', tone: 'violet' },
  received: { label: 'Ricevuto', tone: 'success' },
  cancelled: { label: 'Annullato', tone: 'danger' },
}

export const equipmentStatus: Record<EquipmentStatus, LabelDef> = {
  operational: { label: 'Operativa', tone: 'success' },
  maintenance: { label: 'In manutenzione', tone: 'warning' },
  out_of_service: { label: 'Fuori servizio', tone: 'danger' },
}

export const invoiceStatus: Record<InvoiceStatus, LabelDef> = {
  draft: { label: 'Bozza', tone: 'neutral' },
  issued: { label: 'Emessa', tone: 'info' },
  partially_paid: { label: 'Pagata in parte', tone: 'violet' },
  paid: { label: 'Pagata', tone: 'success' },
  overdue: { label: 'Scaduta', tone: 'danger' },
  cancelled: { label: 'Annullata', tone: 'neutral' },
}

export const paymentMethod: Record<PaymentMethod, string> = {
  cash: 'Contanti',
  card: 'Carta / POS',
  bank_transfer: 'Bonifico',
  other: 'Altro',
}

export const expenseCategory: Record<ExpenseCategory, { label: string; color: string }> = {
  supplier: { label: 'Fornitori', color: '#2a9d8f' },
  staff: { label: 'Personale', color: '#123047' },
  equipment: { label: 'Attrezzature', color: '#7c3aed' },
  rent: { label: 'Affitto', color: '#f59e0b' },
  utilities: { label: 'Utenze', color: '#2563eb' },
  other: { label: 'Altro', color: '#94a3b8' },
}

export const notificationCategory: Record<NotificationCategory, { label: string; tone: Tone }> = {
  appointment_new: { label: 'Nuovo appuntamento', tone: 'info' },
  appointment_reminder: { label: 'Promemoria', tone: 'teal' },
  appointment_cancelled: { label: 'Annullamento', tone: 'neutral' },
  patient_new: { label: 'Nuovo paziente', tone: 'success' },
  inventory_low: { label: 'Scorte basse', tone: 'warning' },
  medicine_expiring: { label: 'Farmaco in scadenza', tone: 'warning' },
  payment_pending: { label: 'Pagamento in sospeso', tone: 'violet' },
  invoice_overdue: { label: 'Fattura scaduta', tone: 'danger' },
  leave_request: { label: 'Richiesta assenza', tone: 'primary' },
}

export const communicationKind: Record<CommunicationKind, string> = {
  confirmation: 'Conferma appuntamento',
  reminder: 'Promemoria',
  reschedule: 'Spostamento',
  cancellation: 'Annullamento',
  follow_up: 'Richiamo / follow-up',
}

export const communicationChannel: Record<CommunicationChannel, string> = {
  email: 'Email',
  whatsapp: 'WhatsApp',
  sms: 'SMS',
}

export const communicationStatus: Record<CommunicationStatus, LabelDef> = {
  pending: { label: 'Da gestire', tone: 'warning' },
  opened_manually: { label: 'Aperto manualmente', tone: 'info' },
  skipped: { label: 'Non inviato', tone: 'neutral' },
}

export type StockStatus = 'ok' | 'low' | 'out' | 'expiring' | 'expired'
export const stockStatus: Record<StockStatus, LabelDef> = {
  ok: { label: 'Disponibile', tone: 'success' },
  low: { label: 'Scorta bassa', tone: 'warning' },
  out: { label: 'Esaurito', tone: 'danger' },
  expiring: { label: 'In scadenza', tone: 'warning' },
  expired: { label: 'Scaduto', tone: 'danger' },
}
