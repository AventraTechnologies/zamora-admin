import {
  LayoutDashboard, Users, CalendarClock, CalendarDays, Stethoscope, FileHeart, Pill, UserCog, Boxes, PackageOpen, Truck, Wrench,
  Receipt, CreditCard, Wallet, Landmark, ChartLine, FileBarChart, Bell, ShieldCheck, Settings, ScrollText, type LucideIcon,
} from 'lucide-react'
import type { Permission } from '@/types'

export type NavItem = { to: string; label: string; icon: LucideIcon; perms: Permission[] }
export type NavGroup = { label: string; items: NavItem[] }

/** perms: l'utente vede la voce se ha ALMENO UNO dei permessi */
export const NAV: NavGroup[] = [
  { label: 'Panoramica', items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, perms: ['dashboard.view'] }] },
  {
    label: 'Gestione clinica',
    items: [
      { to: '/patients', label: 'Pazienti', icon: Users, perms: ['patients.view'] },
      { to: '/appointments', label: 'Appuntamenti', icon: CalendarClock, perms: ['appointments.view'] },
      { to: '/calendar', label: 'Agenda', icon: CalendarDays, perms: ['appointments.view'] },
      { to: '/treatments', label: 'Trattamenti', icon: Stethoscope, perms: ['treatments.view'] },
      { to: '/records', label: 'Cartelle cliniche', icon: FileHeart, perms: ['clinical.view'] },
      { to: '/prescriptions', label: 'Prescrizioni', icon: Pill, perms: ['prescriptions.view'] },
    ],
  },
  {
    label: 'Operatività',
    items: [
      { to: '/staff', label: 'Personale', icon: UserCog, perms: ['staff.view'] },
      { to: '/inventory', label: 'Magazzino', icon: Boxes, perms: ['inventory.view'] },
      { to: '/medicines', label: 'Farmaci e forniture', icon: PackageOpen, perms: ['medicines.view'] },
      { to: '/suppliers', label: 'Fornitori e ordini', icon: Truck, perms: ['suppliers.view'] },
      { to: '/equipment', label: 'Attrezzature', icon: Wrench, perms: ['equipment.view'] },
    ],
  },
  {
    label: 'Amministrazione',
    items: [
      { to: '/billing', label: 'Fatture', icon: Receipt, perms: ['billing.view'] },
      { to: '/payments', label: 'Pagamenti', icon: CreditCard, perms: ['payments.manage', 'billing.view'] },
      { to: '/expenses', label: 'Spese', icon: Wallet, perms: ['expenses.view'] },
      { to: '/finance', label: 'Report finanziari', icon: Landmark, perms: ['finance.view'] },
    ],
  },
  {
    label: 'Analisi',
    items: [
      { to: '/analytics', label: 'Statistiche', icon: ChartLine, perms: ['analytics.view'] },
      { to: '/reports', label: 'Report', icon: FileBarChart, perms: ['reports.view'] },
    ],
  },
  {
    label: 'Sistema',
    items: [
      { to: '/notifications', label: 'Notifiche', icon: Bell, perms: ['notifications.view'] },
      { to: '/roles', label: 'Utenti e permessi', icon: ShieldCheck, perms: ['users.manage', 'roles.manage'] },
      { to: '/settings', label: 'Impostazioni', icon: Settings, perms: ['settings.manage'] },
      { to: '/audit', label: 'Registro attività', icon: ScrollText, perms: ['audit.view'] },
    ],
  },
]

export function visibleNav(has: (p: Permission) => boolean) {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.perms.some(has)) })).filter((g) => g.items.length)
}

/** Prima pagina accessibile (per utenti senza dashboard) */
export function firstAllowedPath(has: (p: Permission) => boolean) {
  return visibleNav(has)[0]?.items[0]?.to ?? '/notifications'
}
