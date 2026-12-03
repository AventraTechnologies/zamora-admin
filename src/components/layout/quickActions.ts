import type { Permission } from '@/types'

/** Azioni rapide: ogni pagina apre il proprio modulo di creazione con ?new=1 */
export const QUICK_ACTIONS: { id: string; label: string; to: string; perm: Permission }[] = [
  { id: 'qa-patient', label: 'Registra paziente', to: '/patients?new=1', perm: 'patients.create' },
  { id: 'qa-appointment', label: 'Nuovo appuntamento', to: '/appointments?new=1', perm: 'appointments.manage' },
  { id: 'qa-invoice', label: 'Crea fattura', to: '/billing?new=1', perm: 'billing.manage' },
  { id: 'qa-inventory', label: 'Aggiungi articolo a magazzino', to: '/inventory?new=1', perm: 'inventory.manage' },
  { id: 'qa-staff', label: 'Aggiungi membro del personale', to: '/staff?new=1', perm: 'staff.manage' },
  { id: 'qa-prescription', label: 'Nuova prescrizione', to: '/prescriptions?new=1', perm: 'prescriptions.manage' },
]
