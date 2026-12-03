/**
 * Tipi di dominio del gestionale. Unica fonte per UI, servizi e dati demo.
 * Le date sono stringhe ISO (YYYY-MM-DD per i giorni, ISO completo per gli istanti).
 */

export type ID = string

/* ───────────── Accesso e permessi ───────────── */

export type RoleId =
  | 'super_admin'
  | 'clinic_admin'
  | 'dentist'
  | 'assistant'
  | 'receptionist'
  | 'accountant'
  | 'inventory_manager'
  | (string & {})

export type Permission =
  | 'dashboard.view'
  | 'notifications.view'
  | 'patients.view'
  | 'patients.viewAll'
  | 'patients.create'
  | 'patients.edit'
  | 'patients.archive'
  | 'clinical.view'
  | 'clinical.edit'
  | 'documents.view'
  | 'documents.manage'
  | 'appointments.view'
  | 'appointments.manage'
  | 'treatments.view'
  | 'treatments.manage'
  | 'plans.manage'
  | 'prescriptions.view'
  | 'prescriptions.manage'
  | 'staff.view'
  | 'staff.manage'
  | 'leave.approve'
  | 'inventory.view'
  | 'inventory.manage'
  | 'medicines.view'
  | 'medicines.manage'
  | 'suppliers.view'
  | 'suppliers.manage'
  | 'purchases.approve'
  | 'equipment.view'
  | 'equipment.manage'
  | 'billing.view'
  | 'billing.manage'
  | 'payments.manage'
  | 'expenses.view'
  | 'expenses.manage'
  | 'finance.view'
  | 'analytics.view'
  | 'reports.view'
  | 'data.export'
  | 'users.manage'
  | 'roles.manage'
  | 'settings.manage'
  | 'audit.view'

export type Role = {
  id: RoleId
  name: string
  description: string
  permissions: Permission[]
  /** I ruoli di sistema non possono essere eliminati; il Super Amministratore non è modificabile */
  system: boolean
  locked?: boolean
}

export type UserAccount = {
  id: ID
  staffId: ID
  email: string
  /** SOLO DEMO: in produzione la password è gestita dal backend (hash) e mai dal frontend */
  demoPassword: string
  roleId: RoleId
  active: boolean
  lastLoginAt?: string
  createdAt: string
}

/* ───────────── Personale ───────────── */

export type StaffStatus = 'active' | 'on_leave' | 'inactive'

/** Fasce orarie per giorno della settimana (0 = domenica … 6 = sabato) */
export type WeekSchedule = Record<number, { start: string; end: string }[]>

export type Staff = {
  id: ID
  code: string
  firstName: string
  lastName: string
  title?: string
  roleId: RoleId
  position: string
  specialization?: string
  email: string
  phone: string
  status: StaffStatus
  joinedAt: string
  color: string
  /** Prenotabile in agenda (odontoiatri e igienisti) */
  bookable: boolean
  schedule: WeekSchedule
  bio?: string
}

export type LeaveType = 'ferie' | 'malattia' | 'permesso' | 'formazione'
export type LeaveStatus = 'pending' | 'approved' | 'rejected'
export type Leave = {
  id: ID
  staffId: ID
  type: LeaveType
  from: string
  to: string
  status: LeaveStatus
  note?: string
  requestedAt: string
  decidedBy?: ID
}

export type Holiday = { id: ID; date: string; name: string }

/* ───────────── Pazienti ───────────── */

export type Gender = 'F' | 'M' | 'X'
export type PatientStatus = 'active' | 'inactive' | 'archived'

export type ConsentType = 'privacy' | 'trattamento_dati_sanitari' | 'comunicazioni' | 'consenso_informato'
export type Consent = { type: ConsentType; granted: boolean; date: string; recordedBy: ID }

export type Patient = {
  id: ID
  code: string
  firstName: string
  lastName: string
  dob: string
  gender: Gender
  phone: string
  email: string
  address: string
  city: string
  postalCode: string
  country: string
  emergencyContact: { name: string; phone: string; relation: string }
  medicalHistory: string
  allergies: string[]
  conditions: string[]
  medications: string[]
  surgeries: string
  alerts: string[]
  notes: string
  status: PatientStatus
  registeredAt: string
  assignedDentistId?: ID
  consents: Consent[]
  archivedAt?: string
}

/* ───────────── Appuntamenti ───────────── */

export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'checked_in'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show'

export type AppointmentType = 'prima_visita' | 'controllo' | 'trattamento' | 'igiene' | 'urgenza' | 'follow_up'

export type CommunicationKind = 'confirmation' | 'reminder' | 'reschedule' | 'cancellation' | 'follow_up'
export type CommunicationChannel = 'email' | 'whatsapp' | 'sms'
/**
 * Stato della comunicazione. Nessun provider è collegato: il sistema NON dichiara mai
 * "consegnato". "opened_manually" = l'operatore ha aperto email/WhatsApp con il testo precompilato.
 */
export type CommunicationStatus = 'pending' | 'opened_manually' | 'skipped'
export type Communication = {
  id: ID
  kind: CommunicationKind
  channel: CommunicationChannel
  status: CommunicationStatus
  createdAt: string
  handledAt?: string
  handledBy?: ID
  body: string
}

export type Room = { id: ID; name: string; color: string; active: boolean }

export type Appointment = {
  id: ID
  code: string
  patientId: ID
  dentistId: ID
  treatmentId?: ID
  roomId: ID
  start: string
  end: string
  type: AppointmentType
  status: AppointmentStatus
  notes: string
  createdAt: string
  createdBy: ID
  checkedInAt?: string
  startedAt?: string
  completedAt?: string
  cancelledAt?: string
  cancelReason?: string
  rescheduledFrom?: string
  communications: Communication[]
}

/* ───────────── Trattamenti e cartella clinica ───────────── */

export type TreatmentCategory = { id: ID; name: string; color: string; active: boolean }

export type Treatment = {
  id: ID
  code: string
  name: string
  categoryId: ID
  description: string
  duration: number
  price: number
  active: boolean
}

export type PlanStatus = 'proposed' | 'awaiting_approval' | 'approved' | 'in_progress' | 'completed' | 'cancelled'

export type PlanItem = {
  id: ID
  patientId: ID
  treatmentId: ID
  tooth?: number
  status: PlanStatus
  estimatedCost: number
  dentistId: ID
  notes: string
  createdAt: string
  updatedAt: string
  completedAt?: string
  /** Registrazione della procedura eseguita (obbligatoria per il completamento) */
  procedureNoteId?: ID
}

export type ToothCondition =
  | 'healthy'
  | 'caries'
  | 'filled'
  | 'crown'
  | 'root_canal'
  | 'missing'
  | 'extraction_required'
  | 'implant'
  | 'bridge'

/** Osservazione registrata su un dente (storico: lo stato attuale è l'ultima registrazione) */
export type ToothRecord = {
  id: ID
  patientId: ID
  tooth: number
  condition: ToothCondition
  surfaces?: string
  note: string
  recordedAt: string
  recordedBy: ID
}

export type ClinicalNoteKind = 'examination' | 'diagnosis' | 'procedure' | 'observation' | 'follow_up' | 'note' | 'communication'

export type ClinicalNote = {
  id: ID
  patientId: ID
  authorId: ID
  kind: ClinicalNoteKind
  title: string
  body: string
  teeth: number[]
  appointmentId?: ID
  treatmentId?: ID
  followUpInstructions?: string
  createdAt: string
  documentIds: ID[]
}

export type DocumentType = 'xray' | 'photo' | 'medical' | 'consent' | 'other'
export type PatientDocument = {
  id: ID
  patientId: ID
  type: DocumentType
  name: string
  size: number
  mime: string
  uploadedAt: string
  uploadedBy: ID
  /** Visibile solo a chi ha accesso clinico */
  restricted: boolean
  description?: string
}

/* ───────────── Farmaci e ricette ───────────── */

export type Medicine = {
  id: ID
  code: string
  name: string
  activeIngredient: string
  brand: string
  form: string
  strength: string
  quantity: number
  unit: string
  minStock: number
  batch: string
  expiry: string
  supplierId?: ID
  storage: string
  unitCost: number
  archived: boolean
}

export type PrescriptionStatus = 'draft' | 'active' | 'completed' | 'cancelled'
export type PrescriptionItem = {
  id: ID
  medicineId?: ID
  medicineName: string
  dosage: string
  frequency: string
  duration: string
  instructions: string
}
export type Prescription = {
  id: ID
  code: string
  patientId: ID
  dentistId: ID
  items: PrescriptionItem[]
  date: string
  status: PrescriptionStatus
  notes: string
  createdAt: string
  approvedAt?: string
}

/* ───────────── Magazzino, fornitori, attrezzature ───────────── */

export type InventoryCategory = { id: ID; name: string }

export type InventoryItem = {
  id: ID
  code: string
  name: string
  categoryId: ID
  sku: string
  quantity: number
  unit: string
  minStock: number
  supplierId?: ID
  unitCost: number
  expiry?: string
  location: string
  archived: boolean
}

export type StockItemType = 'inventory' | 'medicine'
export type MovementType = 'in' | 'out' | 'adjustment'
export type StockMovement = {
  id: ID
  itemType: StockItemType
  itemId: ID
  type: MovementType
  /** Variazione con segno (positiva = carico) */
  delta: number
  balanceAfter: number
  at: string
  staffId: ID
  reason: string
  reference?: string
}

export type Supplier = {
  id: ID
  code: string
  name: string
  contact: string
  email: string
  phone: string
  address: string
  vat: string
  products: string
  paymentTerms: string
  active: boolean
}

export type POStatus = 'draft' | 'pending' | 'approved' | 'ordered' | 'partially_received' | 'received' | 'cancelled'
export type POLine = {
  id: ID
  itemType: StockItemType
  itemId: ID
  description: string
  qty: number
  unitPrice: number
  receivedQty: number
}
export type PurchaseOrder = {
  id: ID
  code: string
  supplierId: ID
  status: POStatus
  createdAt: string
  expectedAt?: string
  lines: POLine[]
  notes: string
  createdBy: ID
  history: { at: string; status: POStatus; by: ID; note?: string }[]
}

export type EquipmentStatus = 'operational' | 'maintenance' | 'out_of_service'
export type Equipment = {
  id: ID
  code: string
  name: string
  model: string
  serial: string
  roomId?: ID
  purchaseDate: string
  lastMaintenance?: string
  nextMaintenance?: string
  status: EquipmentStatus
  value: number
  notes: string
}

/* ───────────── Amministrazione e contabilità ───────────── */

export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled'
export type InvoiceLine = {
  id: ID
  kind: 'treatment' | 'product' | 'custom'
  refId?: ID
  description: string
  qty: number
  unitPrice: number
  discountPct: number
  vatRateId: ID
}
export type Invoice = {
  id: ID
  number: string
  patientId: ID
  issueDate: string
  dueDate: string
  /** Stato memorizzato; "overdue", "partially_paid" e "paid" sono calcolati dai pagamenti */
  status: 'draft' | 'issued' | 'cancelled'
  lines: InvoiceLine[]
  notes: string
  createdBy: ID
  createdAt: string
  appointmentId?: ID
  stampDuty: number
}

export type PaymentMethod = 'cash' | 'card' | 'bank_transfer' | 'other'
export type Payment = {
  id: ID
  code: string
  invoiceId: ID
  patientId: ID
  date: string
  amount: number
  method: PaymentMethod
  reference: string
  recordedBy: ID
  createdAt: string
}

export type ExpenseCategory = 'supplier' | 'staff' | 'equipment' | 'rent' | 'utilities' | 'other'
export type Expense = {
  id: ID
  code: string
  date: string
  category: ExpenseCategory
  description: string
  amount: number
  supplierId?: ID
  method: PaymentMethod
  reference: string
  recordedBy: ID
}

/* ───────────── Notifiche, audit, impostazioni ───────────── */

export type NotificationCategory =
  | 'appointment_new'
  | 'appointment_reminder'
  | 'appointment_cancelled'
  | 'patient_new'
  | 'inventory_low'
  | 'medicine_expiring'
  | 'payment_pending'
  | 'invoice_overdue'
  | 'leave_request'

export type AppNotification = {
  id: ID
  category: NotificationCategory
  title: string
  body: string
  at: string
  read: boolean
  link?: string
  /** Chiave di deduplica per gli avvisi generati automaticamente */
  key?: string
}

export type AuditEntry = {
  id: ID
  at: string
  userId: ID
  action: string
  module: string
  recordId?: ID
  recordLabel?: string
  details?: string
}

export type VatRate = { id: ID; label: string; rate: number; note?: string }

export type Settings = {
  clinic: {
    name: string
    legalName: string
    address: string
    city: string
    postalCode: string
    province: string
    country: string
    phone: string
    mobile: string
    email: string
    pec: string
    vatNumber: string
    fiscalCode: string
    logoDataUrl?: string
  }
  tax: {
    vatRates: VatRate[]
    defaultTreatmentVatRateId: ID
    defaultProductVatRateId: ID
  }
  invoice: {
    prefix: string
    nextNumber: number
    year: number
    paymentTermsDays: number
    footer: string
    stampDutyEnabled: boolean
    stampDutyThreshold: number
    stampDutyAmount: number
  }
  appointments: {
    defaultDuration: number
    slotMinutes: number
    workingDays: number[]
    dayStart: string
    dayEnd: string
    reminderHoursBefore: number
    reminderChannels: CommunicationChannel[]
    confirmationTemplate: string
    reminderTemplate: string
  }
  inventory: {
    expiryWarningDays: number
    defaultMinStock: number
  }
  system: {
    dateFormat: 'dd/MM/yyyy' | 'yyyy-MM-dd'
    currency: 'EUR'
    language: 'it'
    timezone: 'Europe/Rome'
    sessionTimeoutMin: number
  }
  privacy: {
    clinicalRetentionYears: number
    inactivePatientReviewYears: number
    auditRetentionYears: number
  }
}
