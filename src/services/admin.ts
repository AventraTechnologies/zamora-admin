/**
 * Servizi di amministrazione: autenticazione (demo), utenti, ruoli, impostazioni, notifiche, avvisi automatici.
 */
import type { Permission, Role, RoleId, Room, Settings } from '@/types'
import { db } from '@/store/db'
import { useSession } from '@/store/session'
import { audit, auditEntry, currentUser, latency, notification, requirePerm, ValidationError } from './context'
import { fullName, invoiceViews, stockFlags } from './derived'
import { uid } from '@/utils/id'
import { diffDays, toISODate } from '@/utils/date'
import { formatDate, formatEUR } from '@/utils/format'
import { DEFAULT_ROLES } from '@/lib/permissions'
import { communicationText } from './clinic'

/* ═════════════ AUTENTICAZIONE (DEMO) ═════════════ */

const attempts = new Map<string, { count: number; until: number }>()

/**
 * Accesso DEMO: le credenziali sono verificate nel browser solo per il prototipo.
 * In produzione: endpoint /auth/login con password hash (argon2/bcrypt), rate limiting lato server,
 * MFA per i ruoli con accesso ai dati sanitari, JWT a breve scadenza e refresh token httpOnly.
 */
export async function login(email: string, password: string) {
  await latency(450)
  const key = email.trim().toLowerCase()
  const a = attempts.get(key)
  if (a && a.until > Date.now()) throw new ValidationError('Troppi tentativi. Riprova tra qualche minuto.')
  const s = db()
  const user = s.users.find((u) => u.email.toLowerCase() === key)
  if (!user || user.demoPassword !== password) {
    const count = (a?.count || 0) + 1
    attempts.set(key, { count, until: count >= 5 ? Date.now() + 5 * 60000 : 0 })
    throw new ValidationError('Email o password non corretti.')
  }
  if (!user.active) throw new ValidationError('Account disattivato. Contatta l’amministratore dello studio.')
  attempts.delete(key)
  s.commit({
    users: s.users.map((u) => (u.id === user.id ? { ...u, lastLoginAt: new Date().toISOString() } : u)),
    audit: [auditEntry({ action: 'Accesso', module: 'Autenticazione' }, user.id), ...s.audit],
  })
  useSession.getState().login(user.id)
  syncSystemAlerts()
  return user
}

export function logout(reason?: 'timeout') {
  const cu = currentUser()
  if (cu) {
    const s = db()
    s.commit({ audit: [auditEntry({ action: reason === 'timeout' ? 'Sessione scaduta per inattività' : 'Disconnessione', module: 'Autenticazione' }, cu.user.id), ...s.audit] })
  }
  useSession.getState().logout()
}

/* ═════════════ UTENTI E RUOLI ═════════════ */

export async function saveUser(input: { id?: string; staffId: string; email: string; roleId: RoleId; active: boolean; password?: string }) {
  const cu = requirePerm('users.manage')
  if (!/^\S+@\S+\.\S+$/.test(input.email)) throw new ValidationError('Email non valida.')
  await latency()
  const s = db()
  if (s.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase() && u.id !== input.id)) throw new ValidationError('Email già associata a un altro account.')
  if (input.id === cu.user.id && (!input.active || input.roleId !== cu.user.roleId)) throw new ValidationError('Non puoi disattivare o cambiare ruolo al tuo account.')
  if (input.roleId === 'super_admin' && cu.role.id !== 'super_admin') throw new ValidationError('Solo un Super Amministratore può assegnare questo ruolo.')
  const staff = s.staff.find((x) => x.id === input.staffId)
  if (input.id) {
    s.commit({
      users: s.users.map((u) => (u.id === input.id ? { ...u, email: input.email, roleId: input.roleId, active: input.active, demoPassword: input.password || u.demoPassword } : u)),
      staff: s.staff.map((x) => (x.id === input.staffId ? { ...x, roleId: input.roleId } : x)),
    })
    audit({ action: 'Account modificato', module: 'Utenti', recordId: input.id, recordLabel: fullName(staff), details: `Ruolo: ${s.roles.find((r) => r.id === input.roleId)?.name}; ${input.active ? 'attivo' : 'disattivato'}${input.password ? '; password reimpostata' : ''}` })
  } else {
    if (s.users.some((u) => u.staffId === input.staffId)) throw new ValidationError('Questo membro del personale ha già un account.')
    if (!input.password || input.password.length < 8) throw new ValidationError('La password deve avere almeno 8 caratteri.')
    s.commit({
      users: [...s.users, { id: uid('usr'), staffId: input.staffId, email: input.email, roleId: input.roleId, active: input.active, demoPassword: input.password, createdAt: new Date().toISOString() }],
      staff: s.staff.map((x) => (x.id === input.staffId ? { ...x, roleId: input.roleId } : x)),
    })
    audit({ action: 'Account creato', module: 'Utenti', recordLabel: fullName(staff) })
  }
}

export async function saveRole(input: { id?: string; name: string; description: string; permissions: Permission[] }) {
  requirePerm('roles.manage')
  if (!input.name.trim()) throw new ValidationError('Il nome del ruolo è obbligatorio.')
  await latency()
  const s = db()
  if (input.id) {
    const prev = s.roles.find((r) => r.id === input.id)!
    if (prev.locked) throw new ValidationError('Il ruolo Super Amministratore non è modificabile.')
    const added = input.permissions.filter((p) => !prev.permissions.includes(p))
    const removed = prev.permissions.filter((p) => !input.permissions.includes(p))
    s.commit({ roles: s.roles.map((r) => (r.id === input.id ? { ...r, ...input, id: r.id } : r)) })
    audit({ action: 'Ruolo modificato', module: 'Ruoli e permessi', recordId: input.id, recordLabel: input.name, details: [added.length && `+ ${added.join(', ')}`, removed.length && `− ${removed.join(', ')}`].filter(Boolean).join(' · ') || undefined })
  } else {
    const role: Role = { id: uid('role'), name: input.name, description: input.description, permissions: input.permissions, system: false }
    s.commit({ roles: [...s.roles, role] })
    audit({ action: 'Ruolo creato', module: 'Ruoli e permessi', recordId: role.id, recordLabel: role.name })
  }
}

export async function deleteRole(id: string) {
  requirePerm('roles.manage')
  const s = db()
  const r = s.roles.find((x) => x.id === id)!
  if (r.system) throw new ValidationError('I ruoli di sistema non possono essere eliminati.')
  if (s.users.some((u) => u.roleId === id)) throw new ValidationError('Il ruolo è assegnato ad almeno un utente.')
  await latency()
  s.commit({ roles: s.roles.filter((x) => x.id !== id) })
  audit({ action: 'Ruolo eliminato', module: 'Ruoli e permessi', recordLabel: r.name })
}

export async function resetRole(id: string) {
  const def = DEFAULT_ROLES.find((r) => r.id === id)
  if (!def) return
  await saveRole({ id, name: def.name, description: def.description, permissions: [...def.permissions] })
}

/* ═════════════ IMPOSTAZIONI ═════════════ */

export async function updateSettings<K extends keyof Settings>(section: K, value: Settings[K]) {
  requirePerm('settings.manage')
  await latency()
  const s = db()
  s.commit({ settings: { ...s.settings, [section]: value } })
  const names: Record<keyof Settings, string> = { clinic: 'Dati dello studio', tax: 'Configurazione IVA', invoice: 'Fatturazione', appointments: 'Agenda', inventory: 'Magazzino', system: 'Sistema', privacy: 'Privacy e conservazione' }
  audit({ action: 'Impostazioni aggiornate', module: 'Impostazioni', recordLabel: names[section] })
}

export async function saveRoom(input: Omit<Room, 'id'> & { id?: string }) {
  requirePerm('settings.manage')
  if (!input.name.trim()) throw new ValidationError('Il nome della sala è obbligatorio.')
  await latency(140)
  const s = db()
  if (input.id) s.commit({ rooms: s.rooms.map((r) => (r.id === input.id ? { ...r, ...input, id: r.id } : r)) })
  else s.commit({ rooms: [...s.rooms, { ...input, id: uid('room') }] })
  audit({ action: input.id ? 'Sala modificata' : 'Sala aggiunta', module: 'Impostazioni', recordLabel: input.name })
}

export async function saveInventoryCategory(name: string, id?: string) {
  requirePerm('settings.manage')
  if (!name.trim()) throw new ValidationError('Nome obbligatorio.')
  await latency(120)
  const s = db()
  if (id) s.commit({ inventoryCategories: s.inventoryCategories.map((c) => (c.id === id ? { ...c, name } : c)) })
  else s.commit({ inventoryCategories: [...s.inventoryCategories, { id: uid('ic'), name }] })
  audit({ action: id ? 'Categoria magazzino modificata' : 'Categoria magazzino aggiunta', module: 'Impostazioni', recordLabel: name })
}

export async function resetDemoData() {
  requirePerm('settings.manage')
  await latency(500)
  const uidBefore = currentUser()?.user.id
  db().reset()
  const s = db()
  if (uidBefore && !s.users.some((u) => u.id === uidBefore)) useSession.getState().logout()
  audit({ action: 'Dati demo reimpostati', module: 'Sistema' })
  syncSystemAlerts()
}

/* ═════════════ NOTIFICHE ═════════════ */

export function markNotificationRead(id: string, read = true) {
  const s = db()
  s.commit({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read } : n)) })
}

export function markAllNotificationsRead(ids?: string[]) {
  const s = db()
  const set = ids ? new Set(ids) : null
  s.commit({ notifications: s.notifications.map((n) => (!set || set.has(n.id) ? { ...n, read: true } : n)) })
}

export function deleteNotification(id: string) {
  const s = db()
  s.commit({ notifications: s.notifications.filter((n) => n.id !== id) })
}

/**
 * Avvisi automatici generati dai dati (scorte, scadenze, fatture, promemoria).
 * Deduplicati per chiave: ogni condizione genera al più una notifica per periodo.
 */
export function syncSystemAlerts() {
  const s = db()
  const today = toISODate(new Date())
  const ym = today.slice(0, 7)
  const warn = s.settings.inventory.expiryWarningDays
  const keys = new Set(s.notifications.map((n) => n.key).filter(Boolean))
  const add: ReturnType<typeof notification>[] = []
  const push = (n: ReturnType<typeof notification>) => {
    if (n.key && keys.has(n.key)) return
    if (n.key) keys.add(n.key)
    add.push(n)
  }

  for (const i of s.inventory.filter((x) => !x.archived)) {
    const f = stockFlags(i.quantity, i.minStock, i.expiry, warn, today)
    if (f.includes('out')) push(notification('inventory_low', 'Articolo esaurito', `${i.name}: giacenza a zero.`, '/inventory?status=out', `low:${i.id}:${ym}:out`))
    else if (f.includes('low')) push(notification('inventory_low', 'Scorta sotto il minimo', `${i.name}: ${i.quantity} ${i.unit} (minimo ${i.minStock}).`, '/inventory?status=low', `low:${i.id}:${ym}:low`))
  }
  for (const m of s.medicines.filter((x) => !x.archived)) {
    if (m.expiry < today) push(notification('medicine_expiring', 'Farmaco scaduto', `${m.name} (lotto ${m.batch}) è scaduto il ${formatDate(m.expiry)}: rimuovere dall’uso.`, '/medicines', `exp:${m.id}:${m.expiry}:expired`))
    else if (diffDays(m.expiry, today) <= warn) push(notification('medicine_expiring', 'Farmaco in scadenza', `${m.name} (lotto ${m.batch}) scade il ${formatDate(m.expiry)}.`, '/medicines', `exp:${m.id}:${m.expiry}`))
    if (m.quantity <= m.minStock) push(notification('inventory_low', m.quantity <= 0 ? 'Farmaco esaurito' : 'Farmaco sotto scorta', `${m.name}: ${m.quantity} disponibili (minimo ${m.minStock}).`, '/medicines', `low:${m.id}:${ym}:${m.quantity <= 0 ? 'out' : 'low'}`))
  }
  const views = invoiceViews(s.invoices, s.payments, s.settings.tax.vatRates, today)
  const overdue = views.filter((v) => v.effectiveStatus === 'overdue')
  if (overdue.length) push(notification('invoice_overdue', `${overdue.length} fatture scadute`, `Saldo da incassare: ${formatEUR(overdue.reduce((t, v) => t + v.balance, 0))}.`, '/billing?status=overdue', `overdue:${today}`))
  const partial = views.filter((v) => v.effectiveStatus === 'partially_paid' || v.effectiveStatus === 'issued')
  if (partial.length) push(notification('payment_pending', `${partial.length} pagamenti in sospeso`, `Fatture emesse non ancora saldate: ${formatEUR(partial.reduce((t, v) => t + v.balance, 0))}.`, '/payments', `pending:${today}`))
  // Prepara (senza inviare) i promemoria per gli appuntamenti entro la finestra configurata
  const horizon = Date.now() + s.settings.appointments.reminderHoursBefore * 3600000
  const nowIso = new Date().toISOString()
  const consentOk = new Set(s.patients.filter((p) => p.consents.find((c) => c.type === 'comunicazioni')?.granted).map((p) => p.id))
  let changed = false
  const appointments = s.appointments.map((a) => {
    if (!['scheduled', 'confirmed'].includes(a.status) || a.start < nowIso || new Date(a.start).getTime() > horizon) return a
    if (!consentOk.has(a.patientId) || a.communications.some((c) => c.kind === 'reminder')) return a
    changed = true
    return { ...a, communications: [...a.communications, { id: uid('com'), kind: 'reminder' as const, channel: s.settings.appointments.reminderChannels[0] ?? 'whatsapp', status: 'pending' as const, createdAt: nowIso, body: communicationText('reminder', a) }] }
  })
  if (changed) s.commit({ appointments })
  const soon = db().appointments.filter((a) => a.start >= nowIso && a.communications.some((c) => c.kind === 'reminder' && c.status === 'pending'))
  if (soon.length) push(notification('appointment_reminder', `${soon.length} promemoria da gestire`, 'Appuntamenti nelle prossime 48 ore con promemoria non ancora inviato.', '/appointments?filter=reminders', `reminders:${today}`))

  if (add.length) s.commit({ notifications: [...add, ...s.notifications].slice(0, 500) })
}
