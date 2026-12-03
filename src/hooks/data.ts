import { useMemo } from 'react'
import type { NotificationCategory, Permission } from '@/types'
import { useDB } from '@/store/db'
import { useCurrentUser } from './useAuth'
import { invoiceViews, visiblePatientIds } from '@/services/derived'
import { today } from '@/utils/date'

export function useToday() {
  return today()
}

export function useMap<T extends { id: string }>(items: T[]) {
  return useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
}

export function useStaffMap() {
  return useMap(useDB((s) => s.staff))
}
export function usePatientMap() {
  return useMap(useDB((s) => s.patients))
}
export function useTreatmentMap() {
  return useMap(useDB((s) => s.treatments))
}

/** Medici prenotabili attivi */
export function useDentists() {
  const staff = useDB((s) => s.staff)
  return useMemo(() => staff.filter((s) => s.bookable && s.status !== 'inactive'), [staff])
}

/**
 * Pazienti visibili all'utente: applica la regola di accesso (odontoiatri → pazienti assegnati).
 * Lo stesso filtro va applicato dall'API: qui evita che la UI mostri dati non autorizzati.
 */
export function useVisiblePatients() {
  const cu = useCurrentUser()
  const patients = useDB((s) => s.patients)
  const appointments = useDB((s) => s.appointments)
  return useMemo(() => {
    if (!cu || !cu.permissions.has('patients.view')) return []
    const vis = visiblePatientIds(patients, appointments, cu.staff.id, cu.permissions.has('patients.viewAll'))
    return vis ? patients.filter((p) => vis.has(p.id)) : patients
  }, [cu, patients, appointments])
}

export function useVisiblePatientIdSet() {
  const list = useVisiblePatients()
  return useMemo(() => new Set(list.map((p) => p.id)), [list])
}

/** Appuntamenti visibili (stessa regola dei pazienti) */
export function useVisibleAppointments() {
  const cu = useCurrentUser()
  const appointments = useDB((s) => s.appointments)
  const ids = useVisiblePatientIdSet()
  return useMemo(() => {
    if (!cu || !cu.permissions.has('appointments.view')) return []
    if (cu.permissions.has('patients.viewAll')) return appointments
    return appointments.filter((a) => a.dentistId === cu.staff.id || ids.has(a.patientId))
  }, [cu, appointments, ids])
}

export function useInvoiceViews() {
  const invoices = useDB((s) => s.invoices)
  const payments = useDB((s) => s.payments)
  const vat = useDB((s) => s.settings.tax.vatRates)
  const t = useToday()
  return useMemo(() => invoiceViews(invoices, payments, vat, t), [invoices, payments, vat, t])
}

const NOTIF_PERMS: Record<NotificationCategory, Permission[]> = {
  appointment_new: ['appointments.view'],
  appointment_reminder: ['appointments.view'],
  appointment_cancelled: ['appointments.view'],
  patient_new: ['patients.view'],
  inventory_low: ['inventory.view', 'medicines.view'],
  medicine_expiring: ['medicines.view'],
  payment_pending: ['billing.view'],
  invoice_overdue: ['billing.view'],
  leave_request: ['leave.approve', 'staff.manage'],
}

/** Notifiche pertinenti al ruolo dell'utente (filtrate per permesso) */
export function useMyNotifications() {
  const all = useDB((s) => s.notifications)
  const cu = useCurrentUser()
  return useMemo(() => all.filter((n) => !!cu && NOTIF_PERMS[n.category].some((p) => cu.permissions.has(p))).sort((a, b) => b.at.localeCompare(a.at)), [all, cu])
}
