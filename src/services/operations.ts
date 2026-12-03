/**
 * Servizi operativi: personale e turni, magazzino, farmaci, fornitori, ordini, attrezzature.
 * Regola: le giacenze cambiano SOLO tramite un movimento di magazzino registrato.
 */
import type {
  Equipment, InventoryItem, Leave, LeaveStatus, Medicine, MovementType, POLine, POStatus, PurchaseOrder, StockItemType,
  StockMovement, Staff, Supplier, UserAccount, WeekSchedule,
} from '@/types'
import { db } from '@/store/db'
import { audit, latency, notify, requirePerm, ValidationError } from './context'
import { fullName } from './derived'
import { nextCode, uid } from '@/utils/id'
import { leaveType, poStatus } from '@/lib/labels'
import { formatDate } from '@/utils/format'
import { toISODate } from '@/utils/date'

const nowISO = () => new Date().toISOString()

/* ═════════════ PERSONALE ═════════════ */

export type StaffInput = Omit<Staff, 'id' | 'code'>

export async function saveStaff(input: StaffInput & { id?: string }, account?: { create: boolean; password: string }) {
  requirePerm('staff.manage')
  if (!input.firstName.trim() || !input.lastName.trim()) throw new ValidationError('Nome e cognome sono obbligatori.')
  if (!/^\S+@\S+\.\S+$/.test(input.email)) throw new ValidationError('Indirizzo email non valido.')
  await latency()
  const s = db()
  if (s.staff.some((x) => x.email.toLowerCase() === input.email.toLowerCase() && x.id !== input.id)) throw new ValidationError('Email già utilizzata da un altro membro del personale.')
  if (input.id) {
    const next = s.staff.map((x) => (x.id === input.id ? { ...x, ...input, id: x.id, code: x.code } : x))
    // Il ruolo dell'account segue il ruolo del profilo
    const users = s.users.map((u) => (u.staffId === input.id ? { ...u, roleId: input.roleId, email: input.email } : u))
    s.commit({ staff: next, users })
    audit({ action: 'Profilo personale modificato', module: 'Personale', recordId: input.id, recordLabel: fullName(input) })
    return s.staff.find((x) => x.id === input.id)!
  }
  const st: Staff = { ...input, id: uid('st'), code: nextCode('STF', s.staff, 3) }
  const patch: { staff: Staff[]; users?: UserAccount[] } = { staff: [...s.staff, st] }
  if (account?.create) {
    requirePerm('users.manage')
    patch.users = [...s.users, { id: uid('usr'), staffId: st.id, email: st.email, demoPassword: account.password, roleId: st.roleId, active: true, createdAt: nowISO() }]
  }
  s.commit(patch)
  audit({ action: 'Membro del personale aggiunto', module: 'Personale', recordId: st.id, recordLabel: fullName(st), details: account?.create ? 'Account di accesso creato' : undefined })
  return st
}

export async function saveSchedule(staffId: string, schedule: WeekSchedule) {
  requirePerm('staff.manage')
  for (const day of Object.values(schedule)) {
    for (const r of day) if (r.end <= r.start) throw new ValidationError('Ogni fascia deve terminare dopo l’inizio.')
  }
  await latency()
  const s = db()
  s.commit({ staff: s.staff.map((x) => (x.id === staffId ? { ...x, schedule } : x)) })
  audit({ action: 'Orario settimanale aggiornato', module: 'Personale', recordId: staffId, recordLabel: fullName(s.staff.find((x) => x.id === staffId)) })
}

export async function requestLeave(input: Omit<Leave, 'id' | 'status' | 'requestedAt' | 'decidedBy'>) {
  const cu = requirePerm('staff.view')
  if (input.to < input.from) throw new ValidationError('La data di fine precede quella di inizio.')
  // Chi non gestisce il personale può chiedere assenze solo per sé
  if (input.staffId !== cu.staff.id && !cu.permissions.has('staff.manage')) throw new ValidationError('Puoi richiedere assenze solo per te stesso.')
  await latency()
  const s = db()
  const lv: Leave = { ...input, id: uid('lv'), status: 'pending', requestedAt: nowISO() }
  s.commit({ leaves: [lv, ...s.leaves] })
  const st = s.staff.find((x) => x.id === input.staffId)
  notify('leave_request', `Richiesta di ${leaveType[input.type].toLowerCase()}`, `${fullName(st)}: dal ${formatDate(input.from)} al ${formatDate(input.to)}.`, '/staff?tab=leave')
  audit({ action: 'Assenza richiesta', module: 'Personale', recordId: lv.id, recordLabel: fullName(st) })
  return lv
}

export async function decideLeave(id: string, status: Exclude<LeaveStatus, 'pending'>) {
  const cu = requirePerm('leave.approve')
  await latency()
  const s = db()
  const lv = s.leaves.find((x) => x.id === id)!
  const leaves = s.leaves.map((x) => (x.id === id ? { ...x, status, decidedBy: cu.staff.id } : x))
  const today = toISODate(new Date())
  const staff = s.staff.map((x) => {
    if (x.id !== lv.staffId || x.status === 'inactive') return x
    const onLeave = leaves.some((l) => l.staffId === x.id && l.status === 'approved' && l.from <= today && l.to >= today)
    return { ...x, status: onLeave ? ('on_leave' as const) : ('active' as const) }
  })
  s.commit({ leaves, staff })
  audit({ action: status === 'approved' ? 'Assenza approvata' : 'Assenza rifiutata', module: 'Personale', recordId: id, recordLabel: fullName(s.staff.find((x) => x.id === lv.staffId)) })
}

export async function saveHoliday(date: string, name: string) {
  requirePerm('staff.manage')
  await latency(120)
  const s = db()
  if (s.holidays.some((h) => h.date === date)) throw new ValidationError('Esiste già una chiusura in questa data.')
  s.commit({ holidays: [...s.holidays, { id: uid('hol'), date, name }].sort((a, b) => a.date.localeCompare(b.date)) })
  audit({ action: 'Chiusura aggiunta', module: 'Personale', recordLabel: `${formatDate(date)} · ${name}` })
}

export async function removeHoliday(id: string) {
  requirePerm('staff.manage')
  await latency(120)
  const s = db()
  const h = s.holidays.find((x) => x.id === id)
  s.commit({ holidays: s.holidays.filter((x) => x.id !== id) })
  audit({ action: 'Chiusura rimossa', module: 'Personale', recordLabel: h ? `${formatDate(h.date)} · ${h.name}` : undefined })
}

/* ═════════════ MAGAZZINO E FARMACI ═════════════ */

function getStock(itemType: StockItemType, itemId: string) {
  const s = db()
  return itemType === 'inventory' ? s.inventory.find((x) => x.id === itemId) : s.medicines.find((x) => x.id === itemId)
}

/**
 * Registra un movimento e aggiorna la giacenza in un'unica operazione.
 * type "adjustment": quantity = giacenza contata (la differenza diventa il movimento).
 */
export function applyMovement(itemType: StockItemType, itemId: string, type: MovementType, quantity: number, reason: string, staffId: string, reference?: string) {
  const s = db()
  const item = getStock(itemType, itemId)
  if (!item) throw new ValidationError('Articolo non trovato.')
  if (!Number.isFinite(quantity) || quantity < 0 || (type !== 'adjustment' && quantity === 0)) throw new ValidationError('Quantità non valida.')
  if (!reason.trim()) throw new ValidationError('Indica il motivo del movimento.')
  const delta = type === 'in' ? quantity : type === 'out' ? -quantity : quantity - item.quantity
  const balance = item.quantity + delta
  if (balance < 0) throw new ValidationError(`Giacenza insufficiente: disponibili ${item.quantity} ${item.unit}.`)
  if (delta === 0) throw new ValidationError('La giacenza contata coincide con quella registrata.')
  const mv: StockMovement = { id: uid('mv'), itemType, itemId, type, delta, balanceAfter: balance, at: nowISO(), staffId, reason, reference }
  if (itemType === 'inventory') s.commit({ inventory: s.inventory.map((x) => (x.id === itemId ? { ...x, quantity: balance } : x)), movements: [...s.movements, mv] })
  else s.commit({ medicines: s.medicines.map((x) => (x.id === itemId ? { ...x, quantity: balance } : x)), movements: [...s.movements, mv] })
  if (balance <= item.minStock) {
    const ym = toISODate(new Date()).slice(0, 7)
    notify('inventory_low', balance <= 0 ? 'Articolo esaurito' : 'Scorta sotto il minimo', `${item.name}: ${balance} ${item.unit} (minimo ${item.minStock}).`, itemType === 'inventory' ? '/inventory?status=low' : '/medicines', `low:${itemId}:${ym}:${balance <= 0 ? 'out' : 'low'}`)
  }
  return mv
}

export async function recordMovement(itemType: StockItemType, itemId: string, type: MovementType, quantity: number, reason: string) {
  const cu = requirePerm(itemType === 'inventory' ? 'inventory.manage' : 'medicines.manage')
  await latency()
  const mv = applyMovement(itemType, itemId, type, quantity, reason, cu.staff.id)
  const item = getStock(itemType, itemId)
  audit({ action: type === 'in' ? 'Carico magazzino' : type === 'out' ? 'Scarico magazzino' : 'Rettifica inventario', module: itemType === 'inventory' ? 'Magazzino' : 'Farmaci', recordId: itemId, recordLabel: item?.name, details: `${reason}: ${mv.delta > 0 ? '+' : ''}${mv.delta}` })
  return mv
}

export async function saveInventoryItem(input: Omit<InventoryItem, 'id' | 'code' | 'archived'> & { id?: string }) {
  const cu = requirePerm('inventory.manage')
  if (!input.name.trim()) throw new ValidationError('Il nome è obbligatorio.')
  if (input.minStock < 0 || input.unitCost < 0) throw new ValidationError('Valori numerici non validi.')
  await latency()
  const s = db()
  if (s.inventory.some((x) => x.sku.toLowerCase() === input.sku.toLowerCase() && x.id !== input.id && input.sku)) throw new ValidationError('SKU già utilizzato.')
  if (input.id) {
    // La quantità NON si modifica qui: serve un movimento
    s.commit({ inventory: s.inventory.map((x) => (x.id === input.id ? { ...x, ...input, quantity: x.quantity, id: x.id, code: x.code } : x)) })
    audit({ action: 'Articolo modificato', module: 'Magazzino', recordId: input.id, recordLabel: input.name })
    return
  }
  const item: InventoryItem = { ...input, quantity: 0, id: uid('inv'), code: nextCode('MAG', s.inventory), archived: false }
  s.commit({ inventory: [...s.inventory, item] })
  if (input.quantity > 0) applyMovement('inventory', item.id, 'in', input.quantity, 'Giacenza iniziale', cu.staff.id)
  audit({ action: 'Articolo creato', module: 'Magazzino', recordId: item.id, recordLabel: item.name, details: `Giacenza iniziale: ${input.quantity}` })
}

export async function setArchived(kind: 'inventory' | 'medicine', id: string, archived: boolean) {
  requirePerm(kind === 'inventory' ? 'inventory.manage' : 'medicines.manage')
  await latency(140)
  const s = db()
  if (kind === 'inventory') s.commit({ inventory: s.inventory.map((x) => (x.id === id ? { ...x, archived } : x)) })
  else s.commit({ medicines: s.medicines.map((x) => (x.id === id ? { ...x, archived } : x)) })
  const name = (kind === 'inventory' ? s.inventory : s.medicines).find((x) => x.id === id)?.name
  audit({ action: archived ? 'Articolo archiviato' : 'Articolo ripristinato', module: kind === 'inventory' ? 'Magazzino' : 'Farmaci', recordId: id, recordLabel: name })
}

export async function saveMedicine(input: Omit<Medicine, 'id' | 'code' | 'archived'> & { id?: string }) {
  const cu = requirePerm('medicines.manage')
  if (!input.name.trim() || !input.activeIngredient.trim()) throw new ValidationError('Nome e principio attivo sono obbligatori.')
  if (!input.batch.trim() || !input.expiry) throw new ValidationError('Lotto e scadenza sono obbligatori per i farmaci.')
  await latency()
  const s = db()
  if (input.id) {
    s.commit({ medicines: s.medicines.map((x) => (x.id === input.id ? { ...x, ...input, quantity: x.quantity, id: x.id, code: x.code } : x)) })
    audit({ action: 'Farmaco modificato', module: 'Farmaci', recordId: input.id, recordLabel: input.name })
    return
  }
  const m: Medicine = { ...input, quantity: 0, id: uid('med'), code: nextCode('FAR', s.medicines, 3), archived: false }
  s.commit({ medicines: [...s.medicines, m] })
  if (input.quantity > 0) applyMovement('medicine', m.id, 'in', input.quantity, `Giacenza iniziale (lotto ${input.batch})`, cu.staff.id)
  audit({ action: 'Farmaco aggiunto', module: 'Farmaci', recordId: m.id, recordLabel: m.name })
}

/* ═════════════ FORNITORI E ORDINI ═════════════ */

export async function saveSupplier(input: Omit<Supplier, 'id' | 'code'> & { id?: string }) {
  requirePerm('suppliers.manage')
  if (!input.name.trim()) throw new ValidationError('La ragione sociale è obbligatoria.')
  if (input.vat && !/^(IT)?\d{11}$/i.test(input.vat.replace(/\s/g, ''))) throw new ValidationError('Partita IVA non valida (11 cifre, prefisso IT facoltativo).')
  await latency()
  const s = db()
  if (input.id) s.commit({ suppliers: s.suppliers.map((x) => (x.id === input.id ? { ...x, ...input, id: x.id, code: x.code } : x)) })
  else s.commit({ suppliers: [...s.suppliers, { ...input, id: uid('sup'), code: nextCode('FOR', s.suppliers, 3) }] })
  audit({ action: input.id ? 'Fornitore modificato' : 'Fornitore aggiunto', module: 'Fornitori', recordLabel: input.name })
}

export async function savePurchaseOrder(input: { id?: string; supplierId: string; expectedAt?: string; notes: string; lines: Omit<POLine, 'id' | 'receivedQty'>[]; submit: boolean }) {
  const cu = requirePerm('suppliers.manage')
  if (!input.supplierId) throw new ValidationError('Seleziona un fornitore.')
  if (!input.lines.length) throw new ValidationError('Aggiungi almeno un articolo.')
  if (input.lines.some((l) => l.qty <= 0 || l.unitPrice < 0)) throw new ValidationError('Quantità e prezzi devono essere positivi.')
  await latency()
  const s = db()
  const status: POStatus = input.submit ? 'pending' : 'draft'
  const lines = input.lines.map((l) => ({ ...l, id: uid('pol'), receivedQty: 0 }))
  if (input.id) {
    const prev = s.purchaseOrders.find((p) => p.id === input.id)!
    if (prev.status !== 'draft') throw new ValidationError('Solo le bozze possono essere modificate.')
    const po = { ...prev, supplierId: input.supplierId, expectedAt: input.expectedAt, notes: input.notes, lines, status, history: input.submit ? [...prev.history, { at: nowISO(), status, by: cu.staff.id }] : prev.history }
    s.commit({ purchaseOrders: s.purchaseOrders.map((p) => (p.id === input.id ? po : p)) })
    audit({ action: 'Ordine modificato', module: 'Fornitori', recordId: po.id, recordLabel: po.code })
    return po
  }
  const year = new Date().getFullYear()
  const sameYear = s.purchaseOrders.filter((p) => p.code.includes(`-${year}-`))
  const po: PurchaseOrder = {
    id: uid('po'), code: nextCode(`ODA-${year}`, sameYear, 3), supplierId: input.supplierId, status, createdAt: nowISO(), expectedAt: input.expectedAt,
    lines, notes: input.notes, createdBy: cu.staff.id, history: [{ at: nowISO(), status: 'draft', by: cu.staff.id }, ...(input.submit ? [{ at: nowISO(), status: 'pending' as const, by: cu.staff.id }] : [])],
  }
  s.commit({ purchaseOrders: [po, ...s.purchaseOrders] })
  audit({ action: 'Ordine di acquisto creato', module: 'Fornitori', recordId: po.id, recordLabel: po.code })
  return po
}

const PO_FLOW: Partial<Record<POStatus, POStatus[]>> = {
  draft: ['pending', 'cancelled'],
  pending: ['approved', 'cancelled', 'draft'],
  approved: ['ordered', 'cancelled'],
  ordered: ['cancelled'],
}
export const poTransitions = (s: POStatus) => PO_FLOW[s] ?? []

export async function setPOStatus(id: string, status: POStatus, note?: string) {
  const cu = status === 'approved' ? requirePerm('purchases.approve') : requirePerm('suppliers.manage')
  await latency(160)
  const s = db()
  const po = s.purchaseOrders.find((p) => p.id === id)!
  if (!poTransitions(po.status).includes(status)) throw new ValidationError(`Passaggio non consentito: ${poStatus[po.status].label} → ${poStatus[status].label}.`)
  s.commit({ purchaseOrders: s.purchaseOrders.map((p) => (p.id === id ? { ...p, status, history: [...p.history, { at: nowISO(), status, by: cu.staff.id, note }] } : p)) })
  audit({ action: `Ordine: ${poStatus[status].label}`, module: 'Fornitori', recordId: id, recordLabel: po.code, details: note })
}

/** Ricevimento merce: genera i movimenti di carico e aggiorna le giacenze */
export async function receivePurchaseOrder(id: string, received: Record<string, number>) {
  const cu = requirePerm('inventory.manage')
  const s0 = db()
  const po = s0.purchaseOrders.find((p) => p.id === id)!
  if (!['ordered', 'partially_received'].includes(po.status)) throw new ValidationError('L’ordine non è in attesa di consegna.')
  const entries = Object.entries(received).filter(([, q]) => q > 0)
  if (!entries.length) throw new ValidationError('Indica almeno una quantità ricevuta.')
  for (const [lineId, q] of entries) {
    const l = po.lines.find((x) => x.id === lineId)!
    if (l.receivedQty + q > l.qty) throw new ValidationError(`${l.description}: ricevuti più pezzi di quelli ordinati.`)
  }
  await latency(300)
  for (const [lineId, q] of entries) {
    const l = po.lines.find((x) => x.id === lineId)!
    applyMovement(l.itemType, l.itemId, 'in', q, 'Ricevimento merce da ordine', cu.staff.id, po.code)
  }
  const s = db()
  const lines = po.lines.map((l) => ({ ...l, receivedQty: l.receivedQty + (received[l.id] || 0) }))
  const complete = lines.every((l) => l.receivedQty >= l.qty)
  const status: POStatus = complete ? 'received' : 'partially_received'
  s.commit({ purchaseOrders: s.purchaseOrders.map((p) => (p.id === id ? { ...p, lines, status, history: [...p.history, { at: nowISO(), status, by: cu.staff.id }] } : p)) })
  audit({ action: complete ? 'Ordine ricevuto' : 'Ordine ricevuto in parte', module: 'Fornitori', recordId: id, recordLabel: po.code, details: `${entries.length} righe caricate a magazzino` })
}

/* ═════════════ ATTREZZATURE ═════════════ */

export async function saveEquipment(input: Omit<Equipment, 'id' | 'code'> & { id?: string }) {
  requirePerm('equipment.manage')
  if (!input.name.trim()) throw new ValidationError('Il nome è obbligatorio.')
  await latency()
  const s = db()
  if (input.id) s.commit({ equipment: s.equipment.map((x) => (x.id === input.id ? { ...x, ...input, id: x.id, code: x.code } : x)) })
  else s.commit({ equipment: [...s.equipment, { ...input, id: uid('eq'), code: nextCode('ATT', s.equipment, 3) }] })
  audit({ action: input.id ? 'Attrezzatura modificata' : 'Attrezzatura aggiunta', module: 'Attrezzature', recordLabel: input.name })
}

export async function logMaintenance(id: string, date: string, nextDate: string, note: string) {
  requirePerm('equipment.manage')
  await latency()
  const s = db()
  const eq = s.equipment.find((x) => x.id === id)!
  s.commit({ equipment: s.equipment.map((x) => (x.id === id ? { ...x, lastMaintenance: date, nextMaintenance: nextDate || undefined, status: 'operational', notes: note ? `${formatDate(date)}: ${note}\n${x.notes}`.trim() : x.notes } : x)) })
  audit({ action: 'Manutenzione registrata', module: 'Attrezzature', recordId: id, recordLabel: eq.name, details: note })
}
