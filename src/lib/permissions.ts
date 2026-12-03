import type { Permission, Role } from '@/types'

/** Catalogo dei permessi, raggruppati per area (usato dall'editor ruoli) */
export const PERMISSION_GROUPS: { group: string; items: { key: Permission; label: string; sensitive?: boolean }[] }[] = [
  { group: 'Generale', items: [
    { key: 'dashboard.view', label: 'Vedere la dashboard' },
    { key: 'notifications.view', label: 'Ricevere notifiche' },
  ] },
  { group: 'Pazienti', items: [
    { key: 'patients.view', label: 'Vedere i pazienti (propri)' },
    { key: 'patients.viewAll', label: 'Vedere tutti i pazienti' },
    { key: 'patients.create', label: 'Registrare pazienti' },
    { key: 'patients.edit', label: 'Modificare anagrafiche' },
    { key: 'patients.archive', label: 'Archiviare pazienti', sensitive: true },
  ] },
  { group: 'Dati clinici', items: [
    { key: 'clinical.view', label: 'Vedere cartella clinica e anamnesi', sensitive: true },
    { key: 'clinical.edit', label: 'Scrivere note cliniche e odontogramma', sensitive: true },
    { key: 'documents.view', label: 'Vedere documenti clinici', sensitive: true },
    { key: 'documents.manage', label: 'Caricare / rimuovere documenti', sensitive: true },
    { key: 'plans.manage', label: 'Gestire piani di cura' },
    { key: 'prescriptions.view', label: 'Vedere prescrizioni', sensitive: true },
    { key: 'prescriptions.manage', label: 'Redigere e firmare prescrizioni', sensitive: true },
  ] },
  { group: 'Agenda', items: [
    { key: 'appointments.view', label: 'Vedere agenda e appuntamenti' },
    { key: 'appointments.manage', label: 'Creare / modificare appuntamenti' },
  ] },
  { group: 'Trattamenti', items: [
    { key: 'treatments.view', label: 'Vedere listino trattamenti' },
    { key: 'treatments.manage', label: 'Gestire listino e categorie' },
  ] },
  { group: 'Personale', items: [
    { key: 'staff.view', label: 'Vedere il personale' },
    { key: 'staff.manage', label: 'Gestire personale e turni' },
    { key: 'leave.approve', label: 'Approvare assenze' },
  ] },
  { group: 'Magazzino', items: [
    { key: 'inventory.view', label: 'Vedere magazzino' },
    { key: 'inventory.manage', label: 'Movimentare magazzino' },
    { key: 'medicines.view', label: 'Vedere farmaci' },
    { key: 'medicines.manage', label: 'Gestire farmaci' },
    { key: 'suppliers.view', label: 'Vedere fornitori e ordini' },
    { key: 'suppliers.manage', label: 'Gestire fornitori e ordini' },
    { key: 'purchases.approve', label: 'Approvare ordini di acquisto' },
    { key: 'equipment.view', label: 'Vedere attrezzature' },
    { key: 'equipment.manage', label: 'Gestire attrezzature' },
  ] },
  { group: 'Amministrazione', items: [
    { key: 'billing.view', label: 'Vedere fatture' },
    { key: 'billing.manage', label: 'Emettere / annullare fatture', sensitive: true },
    { key: 'payments.manage', label: 'Registrare pagamenti' },
    { key: 'expenses.view', label: 'Vedere spese' },
    { key: 'expenses.manage', label: 'Registrare spese' },
    { key: 'finance.view', label: 'Report finanziari' },
  ] },
  { group: 'Analisi', items: [
    { key: 'analytics.view', label: 'Statistiche' },
    { key: 'reports.view', label: 'Report' },
    { key: 'data.export', label: 'Esportare dati (CSV / PDF)', sensitive: true },
  ] },
  { group: 'Sistema', items: [
    { key: 'users.manage', label: 'Gestire utenti', sensitive: true },
    { key: 'roles.manage', label: 'Gestire ruoli e permessi', sensitive: true },
    { key: 'settings.manage', label: 'Modificare impostazioni' },
    { key: 'audit.view', label: 'Consultare il registro attività', sensitive: true },
  ] },
]

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key))

const P = (...p: string[]) => p as Permission[]

export const DEFAULT_ROLES: Role[] = [
  {
    id: 'super_admin', name: 'Super Amministratore', system: true, locked: true,
    description: 'Accesso completo, inclusa la gestione di ruoli e utenti.',
    permissions: [...ALL_PERMISSIONS],
  },
  {
    id: 'clinic_admin', name: 'Amministratore Studio', system: true,
    description: 'Gestione operativa dello studio. Nessuna scrittura clinica.',
    permissions: ALL_PERMISSIONS.filter((p) => !['clinical.edit', 'prescriptions.manage', 'roles.manage'].includes(p)),
  },
  {
    id: 'dentist', name: 'Odontoiatra', system: true,
    description: 'Pazienti assegnati, cartella clinica, piani di cura e prescrizioni.',
    permissions: P('dashboard.view', 'notifications.view', 'patients.view', 'patients.edit', 'clinical.view', 'clinical.edit',
      'documents.view', 'documents.manage', 'plans.manage', 'prescriptions.view', 'prescriptions.manage',
      'appointments.view', 'appointments.manage', 'treatments.view', 'staff.view', 'medicines.view', 'inventory.view', 'equipment.view'),
  },
  {
    id: 'assistant', name: 'Assistente alla Poltrona', system: true,
    description: 'Supporto clinico: agenda, scarico materiali, consultazione cartella.',
    permissions: P('dashboard.view', 'notifications.view', 'patients.view', 'patients.viewAll', 'clinical.view', 'documents.view',
      'appointments.view', 'appointments.manage', 'treatments.view', 'inventory.view', 'inventory.manage', 'medicines.view',
      'equipment.view', 'staff.view'),
  },
  {
    id: 'receptionist', name: 'Segreteria', system: true,
    description: 'Accettazione, anagrafiche, agenda, incassi. Nessun accesso ai dati clinici.',
    permissions: P('dashboard.view', 'notifications.view', 'patients.view', 'patients.viewAll', 'patients.create', 'patients.edit',
      'appointments.view', 'appointments.manage', 'treatments.view', 'billing.view', 'payments.manage', 'staff.view'),
  },
  {
    id: 'accountant', name: 'Contabilità', system: true,
    description: 'Fatture, pagamenti, spese e report finanziari.',
    permissions: P('dashboard.view', 'notifications.view', 'patients.view', 'patients.viewAll', 'billing.view', 'billing.manage',
      'payments.manage', 'expenses.view', 'expenses.manage', 'finance.view', 'reports.view', 'analytics.view',
      'suppliers.view', 'treatments.view', 'data.export'),
  },
  {
    id: 'inventory_manager', name: 'Responsabile Magazzino', system: true,
    description: 'Magazzino, farmaci, fornitori, ordini e attrezzature.',
    permissions: P('dashboard.view', 'notifications.view', 'inventory.view', 'inventory.manage', 'medicines.view', 'medicines.manage',
      'suppliers.view', 'suppliers.manage', 'equipment.view', 'equipment.manage', 'reports.view', 'data.export', 'staff.view'),
  },
]

export class PermissionError extends Error {
  constructor(public permission: Permission) {
    super('Non hai i permessi necessari per questa operazione.')
    this.name = 'PermissionError'
  }
}
