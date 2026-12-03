import type { AppNotification, AuditEntry, NotificationCategory, Permission, Role, Staff, UserAccount } from '@/types'
import { db } from '@/store/db'
import { useSession } from '@/store/session'
import { PermissionError } from '@/lib/permissions'
import { uid } from '@/utils/id'

/**
 * Contesto dei servizi: utente corrente, controllo permessi, audit, notifiche.
 * I controlli qui replicano quelli che il backend (API) dovrà applicare: la UI che nasconde
 * un pulsante NON è una misura di sicurezza.
 */

export type CurrentUser = { user: UserAccount; staff: Staff; role: Role; permissions: Set<Permission> }

export function currentUser(): CurrentUser | null {
  const id = useSession.getState().userId
  if (!id) return null
  const s = db()
  const user = s.users.find((u) => u.id === id)
  if (!user || !user.active) return null
  const staff = s.staff.find((x) => x.id === user.staffId)
  const role = s.roles.find((r) => r.id === user.roleId)
  if (!staff || !role) return null
  return { user, staff, role, permissions: new Set(role.permissions) }
}

export function can(perm: Permission) {
  return currentUser()?.permissions.has(perm) ?? false
}

export function requirePerm(...perms: Permission[]): CurrentUser {
  const cu = currentUser()
  if (!cu) throw new Error('Sessione scaduta. Accedi di nuovo.')
  for (const p of perms) if (!cu.permissions.has(p)) throw new PermissionError(p)
  return cu
}

export function auditEntry(e: Omit<AuditEntry, 'id' | 'at' | 'userId'>, userId?: string): AuditEntry {
  return { id: uid('aud'), at: new Date().toISOString(), userId: userId ?? currentUser()?.user.id ?? 'system', ...e }
}

/** Aggiunge una voce al registro attività */
export function audit(e: Omit<AuditEntry, 'id' | 'at' | 'userId'>) {
  const s = db()
  s.commit({ audit: [auditEntry(e), ...s.audit].slice(0, 5000) })
}

export function notification(category: NotificationCategory, title: string, body: string, link?: string, key?: string): AppNotification {
  return { id: uid('ntf'), category, title, body, link, key, at: new Date().toISOString(), read: false }
}

export function notify(category: NotificationCategory, title: string, body: string, link?: string, key?: string) {
  const s = db()
  if (key && s.notifications.some((n) => n.key === key)) return
  s.commit({ notifications: [notification(category, title, body, link, key), ...s.notifications].slice(0, 500) })
}

/** Latenza simulata: rende visibili gli stati di caricamento come con una vera API */
export const latency = (ms = 220) => new Promise((r) => setTimeout(r, ms + Math.random() * 120))

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}
