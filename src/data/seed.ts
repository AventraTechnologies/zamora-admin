/**
 * Generatore di dati DEMO — tutti i pazienti, i dati clinici e i recapiti sono FITTIZI.
 * Le date sono relative al giorno in cui il database demo viene creato, così la demo è sempre "viva".
 * Generazione deterministica (seed fisso) per risultati riproducibili.
 */
import type {
  AppNotification, Appointment, AppointmentStatus, AppointmentType, AuditEntry, ClinicalNote, Communication,
  Equipment, Expense, Holiday, InventoryCategory, InventoryItem, Invoice, Leave, Medicine, Patient, Payment,
  PaymentMethod, PlanItem, Prescription, PurchaseOrder, Role, Room, Settings, Staff, StockMovement, Supplier,
  ToothCondition, ToothRecord, Treatment, TreatmentCategory, UserAccount, PatientDocument, WeekSchedule,
} from '@/types'
import { DEFAULT_ROLES } from '@/lib/permissions'
import { addDays, addMinutes, pad2, startOfDay, timeToMinutes, toISODate } from '@/utils/date'

/* ───────────── PRNG deterministico ───────────── */
function mulberry32(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
let rnd = mulberry32(20261203)
const chance = (p: number) => rnd() < p
const int = (min: number, max: number) => Math.floor(rnd() * (max - min + 1)) + min
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)]
const pickWeighted = <T,>(items: readonly (readonly [T, number])[]): T => {
  const total = items.reduce((s, [, w]) => s + w, 0)
  let r = rnd() * total
  for (const [v, w] of items) {
    if ((r -= w) <= 0) return v
  }
  return items[items.length - 1][0]
}
const round2 = (n: number) => Math.round(n * 100) / 100

export type Database = {
  meta: { seededAt: string; version: number }
  roles: Role[]
  users: UserAccount[]
  staff: Staff[]
  leaves: Leave[]
  holidays: Holiday[]
  rooms: Room[]
  patients: Patient[]
  appointments: Appointment[]
  treatmentCategories: TreatmentCategory[]
  treatments: Treatment[]
  planItems: PlanItem[]
  toothRecords: ToothRecord[]
  clinicalNotes: ClinicalNote[]
  documents: PatientDocument[]
  medicines: Medicine[]
  prescriptions: Prescription[]
  inventoryCategories: InventoryCategory[]
  inventory: InventoryItem[]
  movements: StockMovement[]
  suppliers: Supplier[]
  purchaseOrders: PurchaseOrder[]
  equipment: Equipment[]
  invoices: Invoice[]
  payments: Payment[]
  expenses: Expense[]
  notifications: AppNotification[]
  audit: AuditEntry[]
  settings: Settings
}

export const DB_VERSION = 6

/* ───────────── Dati statici ───────────── */

const sched = (days: number[], ranges: [string, string][]): WeekSchedule => {
  const s: WeekSchedule = {}
  for (let d = 0; d < 7; d++) s[d] = days.includes(d) ? ranges.map(([start, end]) => ({ start, end })) : []
  return s
}
const FULL: [string, string][] = [['09:00', '13:00'], ['14:00', '19:00']]

function buildStaff(seed: Date): Staff[] {
  const j = (yearsAgo: number, m: number) => toISODate(new Date(seed.getFullYear() - yearsAgo, m, 1))
  const base = (s: Omit<Staff, 'email' | 'code'> & { code?: string }, i: number): Staff => ({
    ...s,
    code: `STF-${String(i + 1).padStart(3, '0')}`,
    email: `${s.firstName}.${s.lastName}`.toLowerCase().replace(/[^a-z.]/g, '') + '@zamora.demo',
  })
  return [
    { id: 'st_marchetti', title: 'Dott.ssa', firstName: 'Elena', lastName: 'Marchetti', roleId: 'super_admin', position: 'Direttore Sanitario · Odontoiatra', specialization: 'Implantologia e protesi', phone: '+39 02 0000 1001', status: 'active', joinedAt: j(12, 2), color: '#123047', bookable: true, schedule: sched([1, 2, 3, 4, 5], FULL), bio: 'Titolare dello studio. Si occupa di implantologia, protesi e riabilitazioni complesse.' },
    { id: 'st_bernardi', title: 'Dott.', firstName: 'Luca', lastName: 'Bernardi', roleId: 'dentist', position: 'Odontoiatra', specialization: 'Endodonzia e conservativa', phone: '+39 02 0000 1002', status: 'active', joinedAt: j(7, 8), color: '#2a9d8f', bookable: true, schedule: sched([1, 3, 4, 5], FULL), bio: 'Endodonzia al microscopio e restauri conservativi.' },
    { id: 'st_rinaldi', title: 'Dott.ssa', firstName: 'Chiara', lastName: 'Rinaldi', roleId: 'dentist', position: 'Ortodontista', specialization: 'Ortodonzia e allineatori', phone: '+39 02 0000 1003', status: 'active', joinedAt: j(5, 0), color: '#7c3aed', bookable: true, schedule: sched([2, 4], FULL), bio: 'Ortodonzia per bambini e adulti, allineatori trasparenti.' },
    { id: 'st_colombo', title: 'Dott.', firstName: 'Marco', lastName: 'Colombo', roleId: 'dentist', position: 'Chirurgo orale', specialization: 'Chirurgia orale', phone: '+39 02 0000 1004', status: 'active', joinedAt: j(3, 4), color: '#d97706', bookable: true, schedule: sched([2, 5], [['09:00', '13:00'], ['14:00', '18:00']]), bio: 'Chirurgia estrattiva, ottavi inclusi, rigenerazione ossea.' },
    { id: 'st_galli', title: 'Dott.ssa', firstName: 'Sara', lastName: 'Galli', roleId: 'dentist', position: 'Igienista dentale', specialization: 'Igiene e prevenzione', phone: '+39 02 0000 1005', status: 'active', joinedAt: j(4, 9), color: '#0891b2', bookable: true, schedule: sched([1, 2, 3, 4, 5], [['08:30', '13:00'], ['14:00', '18:30']]), bio: 'Igiene professionale, parodontologia non chirurgica, prevenzione.' },
    { id: 'st_ferri', firstName: 'Giulia', lastName: 'Ferri', roleId: 'receptionist', position: 'Segreteria e accettazione', phone: '+39 02 0000 1006', status: 'active', joinedAt: j(6, 1), color: '#db2777', bookable: false, schedule: sched([1, 2, 3, 4, 5], [['08:30', '13:00'], ['14:00', '19:00']]) },
    { id: 'st_greco', firstName: 'Paolo', lastName: 'Greco', roleId: 'clinic_admin', position: 'Practice manager', phone: '+39 02 0000 1007', status: 'active', joinedAt: j(8, 5), color: '#475569', bookable: false, schedule: sched([1, 2, 3, 4, 5], [['09:00', '13:00'], ['14:00', '18:00']]) },
    { id: 'st_conti', firstName: 'Anna', lastName: 'Conti', roleId: 'assistant', position: 'Assistente alla poltrona (ASO)', phone: '+39 02 0000 1008', status: 'active', joinedAt: j(4, 2), color: '#16a34a', bookable: false, schedule: sched([1, 2, 3, 4, 5], FULL) },
    { id: 'st_moretti', firstName: 'Davide', lastName: 'Moretti', roleId: 'assistant', position: 'Assistente alla poltrona (ASO)', phone: '+39 02 0000 1009', status: 'on_leave', joinedAt: j(2, 6), color: '#65a30d', bookable: false, schedule: sched([1, 2, 4, 5], FULL) },
    { id: 'st_villa', firstName: 'Francesca', lastName: 'Villa', roleId: 'accountant', position: 'Amministrazione e contabilità', phone: '+39 02 0000 1010', status: 'active', joinedAt: j(3, 10), color: '#9333ea', bookable: false, schedule: sched([2, 4], [['09:00', '13:00'], ['14:00', '17:00']]) },
    { id: 'st_ricci', firstName: 'Matteo', lastName: 'Ricci', roleId: 'inventory_manager', position: 'Responsabile magazzino e sterilizzazione', phone: '+39 02 0000 1011', status: 'active', joinedAt: j(2, 0), color: '#ea580c', bookable: false, schedule: sched([1, 3, 5], [['08:30', '13:00'], ['14:00', '17:30']]) },
  ].map((s, i) => base(s as Omit<Staff, 'email' | 'code'>, i))
}

const ROOMS: Room[] = [
  { id: 'room_1', name: 'Sala 1', color: '#123047', active: true },
  { id: 'room_2', name: 'Sala 2', color: '#2a9d8f', active: true },
  { id: 'room_3', name: 'Sala Chirurgica', color: '#d97706', active: true },
  { id: 'room_4', name: 'Sala Igiene', color: '#0891b2', active: true },
]
const ROOM_BY_DENTIST: Record<string, string> = {
  st_marchetti: 'room_1', st_bernardi: 'room_2', st_rinaldi: 'room_1', st_colombo: 'room_3', st_galli: 'room_4',
}

const CATEGORIES: TreatmentCategory[] = [
  { id: 'cat_general', name: 'Odontoiatria generale', color: '#123047', active: true },
  { id: 'cat_hygiene', name: 'Igiene dentale', color: '#0891b2', active: true },
  { id: 'cat_conservative', name: 'Conservativa', color: '#2563eb', active: true },
  { id: 'cat_ortho', name: 'Ortodonzia', color: '#7c3aed', active: true },
  { id: 'cat_implant', name: 'Implantologia', color: '#0e7490', active: true },
  { id: 'cat_endo', name: 'Endodonzia', color: '#be123c', active: true },
  { id: 'cat_cosmetic', name: 'Odontoiatria estetica', color: '#db2777', active: true },
  { id: 'cat_surgery', name: 'Chirurgia orale', color: '#d97706', active: true },
]

const T = (id: string, categoryId: string, name: string, duration: number, price: number, description: string): Treatment =>
  ({ id, code: '', categoryId, name, duration, price, description, active: true })
const TREATMENTS: Treatment[] = [
  T('tr_first', 'cat_general', 'Prima visita odontoiatrica', 30, 80, 'Visita completa con esame obiettivo, anamnesi e piano di cura.'),
  T('tr_check', 'cat_general', 'Visita di controllo', 30, 60, 'Controllo periodico dello stato di salute orale.'),
  T('tr_xray', 'cat_general', 'Radiografia endorale', 15, 30, 'Radiografia digitale endorale.'),
  T('tr_opt', 'cat_general', 'Ortopantomografia (OPT)', 15, 60, 'Panoramica digitale delle arcate.'),
  T('tr_hyg', 'cat_hygiene', 'Igiene orale professionale', 60, 90, 'Ablazione tartaro, lucidatura e istruzioni di igiene domiciliare.'),
  T('tr_scaling', 'cat_hygiene', 'Levigatura radicolare (quadrante)', 60, 150, 'Terapia parodontale non chirurgica per quadrante.'),
  T('tr_sealant', 'cat_hygiene', 'Sigillatura solchi (per dente)', 30, 40, 'Prevenzione della carie dei solchi.'),
  T('tr_fluor', 'cat_hygiene', 'Fluoroprofilassi', 20, 35, 'Applicazione topica di fluoro.'),
  T('tr_fill1', 'cat_conservative', 'Otturazione in composito (1 superficie)', 45, 110, 'Restauro diretto in composito.'),
  T('tr_fill2', 'cat_conservative', 'Otturazione in composito (2-3 superfici)', 60, 150, 'Restauro diretto complesso in composito.'),
  T('tr_rebuild', 'cat_conservative', 'Ricostruzione con perno', 75, 220, 'Ricostruzione di elemento trattato endodonticamente.'),
  T('tr_inlay', 'cat_conservative', 'Intarsio in ceramica', 90, 650, 'Restauro indiretto in ceramica.'),
  T('tr_orthovisit', 'cat_ortho', 'Visita ortodontica', 45, 90, 'Valutazione ortodontica con fotografie e analisi.'),
  T('tr_braces', 'cat_ortho', 'Apparecchio fisso (arcata)', 60, 1800, 'Applicazione apparecchio fisso su un’arcata.'),
  T('tr_aligners', 'cat_ortho', 'Allineatori trasparenti', 45, 3500, 'Trattamento completo con allineatori trasparenti.'),
  T('tr_orthocheck', 'cat_ortho', 'Controllo ortodontico', 30, 70, 'Controllo e attivazione periodica.'),
  T('tr_implant', 'cat_implant', 'Impianto osteointegrato', 120, 1200, 'Inserimento di impianto in titanio.'),
  T('tr_implantcrown', 'cat_implant', 'Corona su impianto', 60, 950, 'Corona protesica avvitata o cementata su impianto.'),
  T('tr_sinus', 'cat_implant', 'Rialzo del seno mascellare', 120, 1500, 'Rigenerazione ossea pre-implantare.'),
  T('tr_endo1', 'cat_endo', 'Devitalizzazione monoradicolare', 60, 250, 'Trattamento endodontico di elemento monoradicolare.'),
  T('tr_endo3', 'cat_endo', 'Devitalizzazione pluriradicolare', 90, 450, 'Trattamento endodontico di molare.'),
  T('tr_retreat', 'cat_endo', 'Ritrattamento endodontico', 90, 480, 'Ritrattamento di canali già trattati.'),
  T('tr_whitening', 'cat_cosmetic', 'Sbiancamento professionale', 90, 350, 'Sbiancamento alla poltrona.'),
  T('tr_veneer', 'cat_cosmetic', 'Faccetta in ceramica', 90, 800, 'Faccetta estetica in disilicato di litio.'),
  T('tr_crown', 'cat_cosmetic', 'Corona in ceramica integrale', 60, 850, 'Corona protesica in zirconia o disilicato.'),
  T('tr_ext', 'cat_surgery', 'Estrazione semplice', 30, 100, 'Avulsione di elemento erotto.'),
  T('tr_wisdom', 'cat_surgery', 'Estrazione dente del giudizio', 60, 250, 'Avulsione di ottavo incluso o semi-incluso.'),
  T('tr_surgext', 'cat_surgery', 'Estrazione chirurgica complessa', 90, 350, 'Avulsione chirurgica con lembo.'),
].map((t, i) => ({ ...t, code: `TRT-${String(i + 1).padStart(3, '0')}` }))

const TREATMENT_MIX: Record<string, (readonly [string, number])[]> = {
  st_marchetti: [['tr_first', 10], ['tr_check', 14], ['tr_fill1', 8], ['tr_fill2', 5], ['tr_implant', 6], ['tr_implantcrown', 5], ['tr_crown', 6], ['tr_veneer', 2], ['tr_whitening', 3], ['tr_opt', 4], ['tr_inlay', 2]],
  st_bernardi: [['tr_first', 6], ['tr_check', 10], ['tr_fill1', 14], ['tr_fill2', 10], ['tr_endo1', 6], ['tr_endo3', 6], ['tr_retreat', 2], ['tr_rebuild', 4], ['tr_xray', 4]],
  st_rinaldi: [['tr_orthovisit', 6], ['tr_orthocheck', 24], ['tr_braces', 1], ['tr_aligners', 1]],
  st_colombo: [['tr_ext', 8], ['tr_wisdom', 6], ['tr_surgext', 3], ['tr_implant', 5], ['tr_sinus', 1], ['tr_check', 4]],
  st_galli: [['tr_hyg', 24], ['tr_scaling', 5], ['tr_sealant', 2], ['tr_fluor', 2]],
}

const FIRST_F = ['Giulia', 'Francesca', 'Sofia', 'Martina', 'Chiara', 'Alessia', 'Valentina', 'Federica', 'Elisa', 'Laura', 'Silvia', 'Paola', 'Roberta', 'Ilaria', 'Beatrice', 'Camilla', 'Aurora', 'Giorgia', 'Serena', 'Marta', 'Elena', 'Anna', 'Lucia', 'Simona', 'Daniela', 'Monica', 'Cristina', 'Barbara', 'Noemi', 'Greta', 'Irene', 'Veronica', 'Arianna', 'Ludovica', 'Rebecca']
const FIRST_M = ['Marco', 'Alessandro', 'Andrea', 'Matteo', 'Lorenzo', 'Davide', 'Federico', 'Simone', 'Riccardo', 'Stefano', 'Giovanni', 'Francesco', 'Luca', 'Paolo', 'Roberto', 'Massimo', 'Fabio', 'Gabriele', 'Tommaso', 'Edoardo', 'Nicola', 'Claudio', 'Emanuele', 'Filippo', 'Pietro', 'Giacomo', 'Mattia', 'Leonardo', 'Alberto', 'Enrico', 'Michele', 'Daniele', 'Salvatore', 'Antonio']
const LAST = ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Bruno', 'Ricci', 'Marino', 'Greco', 'Gallo', 'Costa', 'Fontana', 'Conti', 'Giordano', 'Mancini', 'Rizzo', 'Lombardi', 'Barbieri', 'Moretti', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone', 'Longo', 'Gentile', 'Martinelli', 'Vitale', 'Lombardo', 'Serra', 'Coppola', 'De Santis', "D'Angelo", 'Marchi', 'Parisi', 'Villa', 'Conte', 'Ferraro', 'Ferri', 'Fabbri', 'Bianco', 'Marini', 'Grasso', 'Valentini', 'Messina', 'Sala', 'De Luca', 'Gatti', 'Pellegrini', 'Palumbo', 'Sanna', 'Farina', 'Rizzi', 'Monti', 'Cattaneo', 'Morelli', 'Amato', 'Silvestri', 'Mazza', 'Testa', 'Pagano', 'Brambilla', 'Riva', 'Sartori', 'Pozzi', 'Bassi', 'Fumagalli', 'Crippa', 'Mauri', 'Bonfanti']
const STREETS = ['Via Washington', 'Via Washington', 'Viale Monte Rosa', 'Via Ravizza', 'Via Frua', 'Via Marghera', 'Via Vercelli', 'Corso Vercelli', 'Via Belfiore', 'Via Giovanni da Procida', 'Via Rasori', 'Piazzale Brescia', 'Via Masaccio', 'Via Correggio', 'Via Sardegna', 'Via Dezza', 'Via Bergognone', 'Viale Papiniano', 'Via Lorenteggio', 'Via Foppa', 'Via Tortona', 'Via Novara', 'Via Gonzaga', 'Via Cimarosa']
const CAPS = ['20144', '20145', '20146', '20149', '20123', '20152', '20147']

const ALLERGIES: (readonly [string, number])[] = [['Penicillina', 5], ['Lattice', 3], ['FANS (ibuprofene)', 3], ['Nichel', 3], ['Clorexidina', 1], ['Pollini', 4]]
const CONDITIONS: (readonly [string, number])[] = [['Ipertensione arteriosa', 8], ['Diabete mellito tipo 2', 4], ['Asma bronchiale', 3], ['Ipotiroidismo', 3], ['Osteoporosi', 2], ['Fibrillazione atriale', 2], ['Reflusso gastroesofageo', 3]]
const MED_FOR: Record<string, string> = {
  'Ipertensione arteriosa': 'Ramipril 5 mg',
  'Diabete mellito tipo 2': 'Metformina 1000 mg',
  'Asma bronchiale': 'Salbutamolo spray al bisogno',
  'Ipotiroidismo': 'Levotiroxina 75 mcg',
  'Osteoporosi': 'Acido alendronico 70 mg (settimanale)',
  'Fibrillazione atriale': 'Apixaban 5 mg',
  'Reflusso gastroesofageo': 'Pantoprazolo 20 mg',
}

const UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
const LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
const ALL_TEETH = [...UPPER, ...LOWER]
const POSTERIOR = ALL_TEETH.filter((t) => t % 10 >= 4)

/* ───────────── Festività ───────────── */
function easterSunday(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(y, month - 1, day)
}
export function italianHolidays(years: number[]): Holiday[] {
  const out: Holiday[] = []
  for (const y of years) {
    const fixed: [number, number, string][] = [
      [1, 1, 'Capodanno'], [1, 6, 'Epifania'], [4, 25, 'Festa della Liberazione'], [5, 1, 'Festa del Lavoro'],
      [6, 2, 'Festa della Repubblica'], [8, 15, 'Ferragosto'], [11, 1, 'Ognissanti'],
      [12, 7, "Sant'Ambrogio (patrono di Milano)"], [12, 8, 'Immacolata Concezione'], [12, 25, 'Natale'], [12, 26, 'Santo Stefano'],
    ]
    for (const [m, d, name] of fixed) out.push({ id: `hol_${y}${pad2(m)}${pad2(d)}`, date: `${y}-${pad2(m)}-${pad2(d)}`, name })
    const em = addDays(easterSunday(y), 1)
    out.push({ id: `hol_${toISODate(em)}`, date: toISODate(em), name: "Lunedì dell'Angelo" })
    // Chiusura estiva dello studio (configurabile)
    for (let d = 10; d <= 21; d++) out.push({ id: `hol_${y}08${pad2(d)}c`, date: `${y}-08-${pad2(d)}`, name: 'Chiusura estiva studio' })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/* ───────────── Impostazioni predefinite ───────────── */
export function defaultSettings(year: number): Settings {
  return {
    clinic: {
      name: 'Studio Dentistico Zamora', legalName: 'Studio Dentistico Zamora',
      address: 'Via Privata Paolo Gerolamo Biumi 3', city: 'Milano', postalCode: '', province: 'MI', country: 'Italia',
      phone: '+39 02 3673 6916', mobile: '+39 320 360 8765', email: 'studiodentistico.zamora@gmail.com',
      pec: '', vatNumber: '', fiscalCode: '',
    },
    tax: {
      vatRates: [
        { id: 'vat_ex10', label: 'Esente art. 10 n. 18', rate: 0, note: 'Prestazioni sanitarie (DPR 633/72) — da verificare con il consulente fiscale' },
        { id: 'vat_22', label: 'IVA 22%', rate: 22 },
        { id: 'vat_10', label: 'IVA 10%', rate: 10 },
        { id: 'vat_4', label: 'IVA 4%', rate: 4 },
      ],
      defaultTreatmentVatRateId: 'vat_ex10',
      defaultProductVatRateId: 'vat_22',
    },
    invoice: {
      prefix: 'FT', nextNumber: 1, year, paymentTermsDays: 30,
      footer: 'Documento generato dal gestionale (prototipo). Non sostituisce la fattura elettronica né l’invio al Sistema Tessera Sanitaria.',
      stampDutyEnabled: true, stampDutyThreshold: 77.47, stampDutyAmount: 2,
    },
    appointments: {
      defaultDuration: 30, slotMinutes: 15, workingDays: [1, 2, 3, 4, 5], dayStart: '08:30', dayEnd: '19:30',
      reminderHoursBefore: 48, reminderChannels: ['whatsapp', 'email'],
      confirmationTemplate: 'Gentile {paziente}, le confermiamo l’appuntamento presso lo Studio Dentistico Zamora il {data} alle {ora} con {medico}. Per spostarlo ci chiami allo 02 3673 6916.',
      reminderTemplate: 'Gentile {paziente}, le ricordiamo l’appuntamento di {data} alle {ora} presso lo Studio Dentistico Zamora, Via P. G. Biumi 3. A presto!',
    },
    inventory: { expiryWarningDays: 60, defaultMinStock: 5 },
    system: { dateFormat: 'dd/MM/yyyy', currency: 'EUR', language: 'it', timezone: 'Europe/Rome', sessionTimeoutMin: 30 },
    privacy: { clinicalRetentionYears: 10, inactivePatientReviewYears: 5, auditRetentionYears: 5 },
  }
}

/* ───────────── Generazione ───────────── */

export function generateDatabase(): Database {
  rnd = mulberry32(20261203)
  const now = new Date()
  const today0 = startOfDay(now)
  const staff = buildStaff(now)
  const dentists = staff.filter((s) => s.bookable)
  const tById = new Map(TREATMENTS.map((t) => [t.id, t]))
  const years = [now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]
  const holidays = italianHolidays(years)
  const holidaySet = new Set(holidays.map((h) => h.date))
  const historyStart = new Date(now.getFullYear(), now.getMonth() - 13, 1)
  const futureEnd = addDays(today0, 28)

  /* Utenti */
  const users: UserAccount[] = staff.map((s) => ({
    id: `usr_${s.id.slice(3)}`, staffId: s.id, email: s.email, demoPassword: 'demo1234', roleId: s.roleId,
    active: s.id !== 'st_moretti', createdAt: s.joinedAt,
    lastLoginAt: addMinutes(now, -int(60, 60 * 24 * 6)).toISOString(),
  }))

  /* Pazienti */
  const patients: Patient[] = []
  const N_PATIENTS = 260
  const usedNames = new Set<string>()
  for (let i = 0; i < N_PATIENTS; i++) {
    const g = chance(0.53) ? 'F' : 'M'
    let firstName = '', lastName = ''
    do {
      firstName = pick(g === 'F' ? FIRST_F : FIRST_M)
      lastName = pick(LAST)
    } while (usedNames.has(firstName + lastName))
    usedNames.add(firstName + lastName)
    // Registrazione: 35% prima della finestra storica, il resto distribuito con crescita recente
    let reg: Date
    if (i < 90) reg = addDays(historyStart, -int(30, 900))
    else {
      const span = (today0.getTime() - historyStart.getTime()) / 86400000
      const tt = Math.pow(rnd(), 0.8) // leggera crescita nel tempo
      reg = addDays(historyStart, Math.floor(tt * span))
    }
    const age = pickWeighted([[int(6, 14), 2], [int(15, 29), 4], [int(30, 49), 6], [int(50, 69), 5], [int(70, 88), 2]] as const)
    const dob = new Date(now.getFullYear() - age, int(0, 11), int(1, 28))
    const allergies = chance(0.22) ? [pickWeighted(ALLERGIES)] : []
    const conditions: string[] = []
    if (age > 40 && chance(0.4)) conditions.push(pickWeighted(CONDITIONS))
    if (age > 55 && chance(0.25)) {
      const c = pickWeighted(CONDITIONS)
      if (!conditions.includes(c)) conditions.push(c)
    }
    const medications = conditions.map((c) => MED_FOR[c]).filter(Boolean)
    const alerts: string[] = []
    if (allergies.includes('Penicillina')) alerts.push('Allergia alla penicillina')
    if (allergies.includes('Lattice')) alerts.push('Allergia al lattice: usare guanti in nitrile')
    if (conditions.includes('Fibrillazione atriale')) alerts.push('Terapia anticoagulante (apixaban)')
    if (conditions.includes('Osteoporosi')) alerts.push('Bisfosfonati: valutare rischio ONJ prima di chirurgia')
    if (conditions.includes('Diabete mellito tipo 2')) alerts.push('Paziente diabetico')
    const assigned = age < 18 && chance(0.6) ? 'st_rinaldi' : pickWeighted([['st_marchetti', 4], ['st_bernardi', 4], ['st_rinaldi', 1], ['st_colombo', 1]] as const)
    const emailUser = `${firstName}.${lastName}`.toLowerCase().replace(/[^a-z.]/g, '')
    const regISO = toISODate(reg)
    patients.push({
      id: `pat_${i + 1}`,
      code: `PAZ-${String(i + 1).padStart(4, '0')}`,
      firstName, lastName, dob: toISODate(dob), gender: chance(0.01) ? 'X' : g,
      phone: `+39 3${int(20, 49)} 555 ${String(int(0, 9999)).padStart(4, '0')}`,
      email: chance(0.88) ? `${emailUser}${int(1, 99)}@example.com` : '',
      address: `${pick(STREETS)} ${int(1, 120)}`, city: 'Milano', postalCode: pick(CAPS), country: 'Italia',
      emergencyContact: chance(0.7) ? { name: `${pick(chance(0.5) ? FIRST_F : FIRST_M)} ${lastName}`, phone: `+39 3${int(20, 49)} 555 ${String(int(0, 9999)).padStart(4, '0')}`, relation: age < 18 ? 'Genitore' : pick(['Coniuge', 'Figlio/a', 'Fratello/Sorella', 'Partner']) } : { name: '', phone: '', relation: '' },
      medicalHistory: conditions.length ? `Anamnesi positiva per ${conditions.join(', ').toLowerCase()}. In cura dal medico di base.` : 'Anamnesi generale negativa.',
      allergies, conditions, medications,
      surgeries: chance(0.15) ? pick(['Appendicectomia', 'Tonsillectomia in età pediatrica', 'Colecistectomia laparoscopica', 'Intervento al menisco']) : '',
      alerts,
      notes: chance(0.15) ? pick(['Preferisce appuntamenti al mattino.', 'Paziente ansioso: dedicare tempo alle spiegazioni.', 'Contattare preferibilmente via WhatsApp.', 'Richiede fattura intestata al coniuge.']) : '',
      status: 'active',
      registeredAt: regISO,
      assignedDentistId: assigned,
      consents: [
        { type: 'privacy', granted: true, date: regISO, recordedBy: 'st_ferri' },
        { type: 'trattamento_dati_sanitari', granted: true, date: regISO, recordedBy: 'st_ferri' },
        { type: 'comunicazioni', granted: chance(0.85), date: regISO, recordedBy: 'st_ferri' },
      ],
    })
  }

  /* Appuntamenti */
  const appointments: Appointment[] = []
  const lastVisit = new Map<string, string>()
  const seenPatients = new Set<string>()
  let apCounter = 0
  const nowMs = now.getTime()
  // Pazienti che non tornano da oltre un anno (diventano "inattivi")
  const lapsed = new Set(patients.slice(0, 90).filter((_, i) => i % 6 === 0).map((p) => p.id))

  for (let d = new Date(historyStart); d <= futureEnd; d = addDays(d, 1)) {
    const iso = toISODate(d)
    const dow = d.getDay()
    if (holidaySet.has(iso) || dow === 0 || dow === 6) continue
    const daysAhead = Math.round((d.getTime() - today0.getTime()) / 86400000)
    // Crescita graduale dell'attività nel tempo + riempimento decrescente nel futuro
    const monthsFromStart = (d.getTime() - historyStart.getTime()) / (86400000 * 30)
    let fill = 0.52 + monthsFromStart * 0.017
    if (daysAhead > 0) fill = Math.max(0.12, 0.85 - daysAhead * 0.028)

    for (const dent of dentists) {
      const shifts = dent.schedule[dow] || []
      if (dent.id === 'st_colombo' && historyStart > d) continue
      for (const sh of shifts) {
        let cursor = timeToMinutes(sh.start)
        const end = timeToMinutes(sh.end)
        while (cursor < end) {
          const trId = pickWeighted(TREATMENT_MIX[dent.id])
          const tr = tById.get(trId)!
          const dur = Math.max(30, Math.ceil(tr.duration / 15) * 15)
          if (cursor + dur > end) break
          if (!chance(fill)) { cursor += 30; continue }

          // Paziente
          const regBefore = (p: Patient) => p.registeredAt <= iso
          let pool = patients.filter((p) => regBefore(p) && !lapsed.has(p.id) && (dent.id === 'st_galli' || p.assignedDentistId === dent.id || (dent.id === 'st_colombo' && chance(0.3))))
          if (!pool.length) pool = patients.filter((p) => regBefore(p) && !lapsed.has(p.id))
          if (!pool.length) { cursor += dur; continue }
          const pat = pick(pool)

          const startD = new Date(d)
          startD.setHours(0, cursor, 0, 0)
          const endD = addMinutes(startD, dur)
          let status: AppointmentStatus
          if (endD.getTime() < nowMs) status = pickWeighted([['completed', 88], ['cancelled', 7], ['no_show', 4]] as const)
          else if (startD.getTime() <= nowMs) status = 'in_progress'
          else if (daysAhead === 0 && startD.getTime() - nowMs < 40 * 60000) status = chance(0.6) ? 'checked_in' : 'confirmed'
          else status = daysAhead <= 2 ? pickWeighted([['confirmed', 7], ['scheduled', 3]] as const) : pickWeighted([['confirmed', 4], ['scheduled', 6]] as const)

          let type: AppointmentType
          if (!seenPatients.has(pat.id) && (trId === 'tr_first' || trId === 'tr_orthovisit')) type = 'prima_visita'
          else if (tr.categoryId === 'cat_hygiene') type = 'igiene'
          else if (trId === 'tr_check' || trId === 'tr_orthocheck') type = chance(0.15) ? 'follow_up' : 'controllo'
          else if (chance(0.04)) type = 'urgenza'
          else type = 'trattamento'
          if (status === 'completed' || status === 'in_progress') seenPatients.add(pat.id)

          apCounter++
          const createdAt = addDays(startD, -int(2, 40))
          const comms: Communication[] = []
          if (status !== 'cancelled' && pat.consents.find((c) => c.type === 'comunicazioni')?.granted) {
            if (status === 'confirmed' || endD.getTime() < nowMs) {
              comms.push({ id: `com_${apCounter}a`, kind: 'confirmation', channel: chance(0.7) ? 'whatsapp' : 'email', status: 'opened_manually', createdAt: createdAt.toISOString(), handledAt: createdAt.toISOString(), handledBy: 'st_ferri', body: '' })
            }
            if (daysAhead >= 0 && daysAhead <= 2 && startD.getTime() > nowMs) {
              comms.push({ id: `com_${apCounter}b`, kind: 'reminder', channel: 'whatsapp', status: 'pending', createdAt: addDays(startD, -2).toISOString(), body: '' })
            }
          }
          const ap: Appointment = {
            id: `apt_${apCounter}`, code: `APP-${String(apCounter).padStart(5, '0')}`,
            patientId: pat.id, dentistId: dent.id, treatmentId: trId, roomId: ROOM_BY_DENTIST[dent.id],
            start: startD.toISOString(), end: endD.toISOString(), type, status,
            notes: chance(0.12) ? pick(['Portare radiografie precedenti.', 'Paziente segnala sensibilità al freddo.', 'Controllo dopo terapia.', 'Richiesta preventivo.', 'Accompagnato da un genitore.']) : '',
            createdAt: createdAt.toISOString(), createdBy: pick(['st_ferri', 'st_ferri', 'st_greco']),
            communications: comms,
          }
          if (status === 'completed') {
            ap.checkedInAt = addMinutes(startD, -int(2, 12)).toISOString()
            ap.startedAt = addMinutes(startD, int(0, 8)).toISOString()
            ap.completedAt = endD.toISOString()
            lastVisit.set(pat.id, iso)
          }
          if (status === 'in_progress') {
            ap.checkedInAt = addMinutes(startD, -6).toISOString()
            ap.startedAt = addMinutes(startD, 2).toISOString()
          }
          if (status === 'checked_in') ap.checkedInAt = addMinutes(now, -int(1, 8)).toISOString()
          if (status === 'cancelled') {
            ap.cancelledAt = addDays(startD, -int(0, 3)).toISOString()
            ap.cancelReason = pick(['Indisposizione del paziente', 'Impegno di lavoro', 'Richiesta del paziente', 'Spostato su altra data'])
          }
          appointments.push(ap)
          cursor += dur
          if (chance(0.15)) cursor += 15
        }
      }
    }
  }

  // Pazienti senza visite da oltre 18 mesi → inattivi; qualche archiviato
  const cutoff = toISODate(addDays(today0, -365))
  for (const p of patients) {
    const lv = lastVisit.get(p.id)
    if (!lv && p.registeredAt < cutoff) p.status = 'inactive'
    else if (lv && lv < cutoff) p.status = 'inactive'
  }
  patients.filter((p) => p.status === 'inactive').slice(0, 4).forEach((p) => { p.status = 'archived'; p.archivedAt = toISODate(addDays(today0, -int(20, 200))) })

  /* Piani di cura, odontogramma, note cliniche */
  const planItems: PlanItem[] = []
  const toothRecords: ToothRecord[] = []
  const clinicalNotes: ClinicalNote[] = []
  let planC = 0, toothC = 0, noteC = 0
  const toothFor = (trId: string): number | undefined => {
    if (['tr_fill1', 'tr_fill2', 'tr_inlay', 'tr_endo3', 'tr_rebuild', 'tr_crown', 'tr_implant', 'tr_implantcrown', 'tr_ext'].includes(trId)) return pick(POSTERIOR)
    if (trId === 'tr_endo1' || trId === 'tr_veneer') return pick([11, 12, 13, 21, 22, 23, 31, 41, 15, 25])
    if (trId === 'tr_wisdom' || trId === 'tr_surgext') return pick([18, 28, 38, 48])
    return undefined
  }
  const condAfter: Record<string, ToothCondition> = {
    tr_fill1: 'filled', tr_fill2: 'filled', tr_inlay: 'filled', tr_rebuild: 'filled', tr_endo1: 'root_canal', tr_endo3: 'root_canal',
    tr_retreat: 'root_canal', tr_crown: 'crown', tr_veneer: 'crown', tr_implant: 'implant', tr_implantcrown: 'implant', tr_ext: 'missing', tr_wisdom: 'missing', tr_surgext: 'missing',
  }
  const condBefore: Record<string, ToothCondition> = {
    tr_fill1: 'caries', tr_fill2: 'caries', tr_inlay: 'caries', tr_endo1: 'caries', tr_endo3: 'caries', tr_ext: 'extraction_required', tr_wisdom: 'extraction_required', tr_surgext: 'extraction_required', tr_implant: 'missing',
  }

  // Situazione iniziale dell'odontogramma alla registrazione
  for (const p of patients) {
    if (!chance(0.85)) continue
    const n = int(1, 5)
    const author = p.assignedDentistId || 'st_marchetti'
    const at = new Date(p.registeredAt)
    at.setHours(10, 0, 0, 0)
    const used = new Set<number>()
    for (let k = 0; k < n; k++) {
      const tooth = pick(ALL_TEETH)
      if (used.has(tooth)) continue
      used.add(tooth)
      const condition = pickWeighted([['filled', 6], ['crown', 2], ['root_canal', 2], ['missing', 2], ['caries', 1]] as const)
      toothRecords.push({ id: `tth_${++toothC}`, patientId: p.id, tooth, condition, note: 'Rilevato alla prima visita.', recordedAt: at.toISOString(), recordedBy: author })
    }
    noteC++
    clinicalNotes.push({
      id: `cn_${noteC}`, patientId: p.id, authorId: author, kind: 'examination', title: 'Esame obiettivo alla prima visita',
      body: `Igiene orale ${pick(['buona', 'discreta', 'da migliorare'])}. Mucose ${pick(['nella norma', 'lievemente arrossate a livello gengivale'])}. ${used.size} elementi con restauri o condizioni registrate in odontogramma.`,
      teeth: [], createdAt: at.toISOString(), documentIds: [],
    })
  }

  const treatmentAppts = appointments.filter((a) => a.type === 'trattamento' || a.type === 'urgenza')
  for (const a of treatmentAppts) {
    const tr = tById.get(a.treatmentId!)!
    const tooth = toothFor(tr.id)
    const created = addDays(new Date(a.start), -int(7, 30))
    if (tr.categoryId === "cat_general") {
      if (a.status === "completed") {
        noteC++
        clinicalNotes.push({ id: `cn_${noteC}`, patientId: a.patientId, authorId: a.dentistId, kind: "examination", title: tr.name, body: "Visita eseguita: esame obiettivo dei tessuti molli e duri, controllo dei restauri presenti. Nessuna urgenza rilevata.", teeth: [], appointmentId: a.id, treatmentId: tr.id, createdAt: a.completedAt!, documentIds: [] })
      }
      continue
    }
    if (a.status === 'completed') {
      noteC++
      const noteId = `cn_${noteC}`
      clinicalNotes.push({
        id: noteId, patientId: a.patientId, authorId: a.dentistId, kind: 'procedure', title: tr.name + (tooth ? ` — elemento ${tooth}` : ''),
        body: `Eseguito: ${tr.name.toLowerCase()}${tooth ? ` su elemento ${tooth}` : ''}. Anestesia locale ${pick(['plessica con articaina 4%', 'tronculare con mepivacaina 3%', 'non necessaria'])}. Decorso intraoperatorio regolare.`,
        teeth: tooth ? [tooth] : [], appointmentId: a.id, treatmentId: tr.id,
        followUpInstructions: ['tr_ext', 'tr_wisdom', 'tr_surgext', 'tr_implant'].includes(tr.id) ? 'Non sciacquare per 24 ore, dieta morbida e fredda. Controllo a 7 giorni.' : undefined,
        createdAt: a.completedAt!, documentIds: [],
      })
      planItems.push({ id: `pl_${++planC}`, patientId: a.patientId, treatmentId: tr.id, tooth, status: 'completed', estimatedCost: tr.price, dentistId: a.dentistId, notes: '', createdAt: created.toISOString(), updatedAt: a.completedAt!, completedAt: a.completedAt!, procedureNoteId: noteId })
      if (tooth && condBefore[tr.id]) toothRecords.push({ id: `tth_${++toothC}`, patientId: a.patientId, tooth, condition: condBefore[tr.id], note: 'Rilevato in visita.', recordedAt: created.toISOString(), recordedBy: a.dentistId })
      if (tooth && condAfter[tr.id]) toothRecords.push({ id: `tth_${++toothC}`, patientId: a.patientId, tooth, condition: condAfter[tr.id], note: `Dopo ${tr.name.toLowerCase()}.`, recordedAt: a.completedAt!, recordedBy: a.dentistId })
    } else if (a.status !== 'cancelled' && a.status !== 'no_show') {
      planItems.push({ id: `pl_${++planC}`, patientId: a.patientId, treatmentId: tr.id, tooth, status: a.status === 'in_progress' ? 'in_progress' : 'approved', estimatedCost: tr.price, dentistId: a.dentistId, notes: 'Programmato in agenda.', createdAt: created.toISOString(), updatedAt: created.toISOString() })
      if (tooth && condBefore[tr.id]) toothRecords.push({ id: `tth_${++toothC}`, patientId: a.patientId, tooth, condition: condBefore[tr.id], note: 'Rilevato in visita.', recordedAt: created.toISOString(), recordedBy: a.dentistId })
    }
  }
  // Proposte di cura non ancora programmate
  const activePatients = patients.filter((p) => p.status === 'active')
  for (let k = 0; k < 70; k++) {
    const p = pick(activePatients)
    const trId = pick(['tr_fill1', 'tr_fill2', 'tr_crown', 'tr_implant', 'tr_endo3', 'tr_whitening', 'tr_inlay', 'tr_veneer', 'tr_aligners', 'tr_wisdom'])
    const tr = tById.get(trId)!
    const dentistId = tr.categoryId === 'cat_ortho' ? 'st_rinaldi' : tr.categoryId === 'cat_surgery' ? 'st_colombo' : p.assignedDentistId || 'st_marchetti'
    const created = addDays(today0, -int(1, 75))
    const tooth = toothFor(trId)
    planItems.push({ id: `pl_${++planC}`, patientId: p.id, treatmentId: trId, tooth, status: pickWeighted([['proposed', 5], ['awaiting_approval', 4], ['approved', 2], ['cancelled', 1]] as const), estimatedCost: tr.price, dentistId, notes: chance(0.3) ? 'Preventivo consegnato al paziente.' : '', createdAt: created.toISOString(), updatedAt: created.toISOString() })
    if (tooth && condBefore[trId]) toothRecords.push({ id: `tth_${++toothC}`, patientId: p.id, tooth, condition: condBefore[trId], note: 'Rilevato in visita.', recordedAt: created.toISOString(), recordedBy: dentistId })
  }

  /* Documenti (solo metadati: la demo non conserva file) */
  const documents: PatientDocument[] = []
  let docC = 0
  for (const p of patients.slice(0, 160)) {
    const at = new Date(p.registeredAt)
    documents.push({ id: `doc_${++docC}`, patientId: p.id, type: 'consent', name: 'Consenso_privacy_firmato.pdf', size: int(120, 400) * 1024, mime: 'application/pdf', uploadedAt: at.toISOString(), uploadedBy: 'st_ferri', restricted: false })
    if (chance(0.6)) documents.push({ id: `doc_${++docC}`, patientId: p.id, type: 'xray', name: `OPT_${p.lastName.replace(/\W/g, '')}_${toISODate(at)}.jpg`, size: int(900, 2600) * 1024, mime: 'image/jpeg', uploadedAt: at.toISOString(), uploadedBy: p.assignedDentistId || 'st_marchetti', restricted: true, description: 'Ortopantomografia iniziale' })
    if (chance(0.25)) documents.push({ id: `doc_${++docC}`, patientId: p.id, type: 'photo', name: 'Foto_intraorali.zip', size: int(4000, 9000) * 1024, mime: 'application/zip', uploadedAt: at.toISOString(), uploadedBy: p.assignedDentistId || 'st_marchetti', restricted: true })
  }

  /* Fornitori */
  const suppliers: Supplier[] = [
    { id: 'sup_1', code: 'FOR-001', name: 'Dentalis Forniture S.r.l.', contact: 'Roberto Sala', email: 'ordini@dentalis-forniture.example', phone: '+39 02 0000 2001', address: 'Via dell’Industria 14, Assago (MI)', vat: 'IT00000000101', products: 'Materiali dentali, compositi, strumentario', paymentTerms: '30 gg data fattura', active: true },
    { id: 'sup_2', code: 'FOR-002', name: 'Lombarda Medical Supply S.p.A.', contact: 'Silvia Brambilla', email: 'vendite@lombardamedical.example', phone: '+39 02 0000 2002', address: 'Viale Certosa 210, Milano', vat: 'IT00000000202', products: 'DPI, monouso, disinfezione', paymentTerms: '60 gg fine mese', active: true },
    { id: 'sup_3', code: 'FOR-003', name: 'Farmadent Distribuzione S.r.l.', contact: 'Giorgio Pozzi', email: 'info@farmadent.example', phone: '+39 02 0000 2003', address: 'Via Gallarate 85, Milano', vat: 'IT00000000303', products: 'Anestetici, farmaci, disinfettanti', paymentTerms: '30 gg data fattura', active: true },
    { id: 'sup_4', code: 'FOR-004', name: 'ImplantLine Italia S.r.l.', contact: 'Laura Fumagalli', email: 'ordini@implantline.example', phone: '+39 02 0000 2004', address: 'Via Stephenson 43, Milano', vat: 'IT00000000404', products: 'Impianti, componentistica protesica', paymentTerms: 'Bonifico anticipato', active: true },
    { id: 'sup_5', code: 'FOR-005', name: 'Ufficio Pro S.n.c.', contact: 'Andrea Crippa', email: 'shop@ufficiopro.example', phone: '+39 02 0000 2005', address: 'Via Washington 70, Milano', vat: 'IT00000000505', products: 'Cancelleria, toner, carta', paymentTerms: 'Rimessa diretta', active: true },
    { id: 'sup_6', code: 'FOR-006', name: 'Ortholab Milano S.r.l.', contact: 'Elisa Mauri', email: 'lab@ortholab.example', phone: '+39 02 0000 2006', address: 'Via Novara 120, Milano', vat: 'IT00000000606', products: 'Laboratorio ortodontico, allineatori', paymentTerms: '30 gg data fattura', active: true },
  ]

  /* Magazzino */
  const inventoryCategories: InventoryCategory[] = [
    { id: 'ic_instr', name: 'Strumentario' },
    { id: 'ic_mat', name: 'Materiali dentali' },
    { id: 'ic_med', name: 'Materiale medico' },
    { id: 'ic_ppe', name: 'DPI' },
    { id: 'ic_clean', name: 'Pulizia e disinfezione' },
    { id: 'ic_office', name: 'Cancelleria' },
    { id: 'ic_equip', name: 'Componenti attrezzature' },
  ]
  type Inv = [string, string, string, string, number, number, string, number, number | null, string, number]
  // nome, categoria, sku, unità, minimo, quantità obiettivo, fornitore, costo, giorni a scadenza|null, ubicazione, consumo settimanale
  const INV: Inv[] = [
    ['Guanti in nitrile taglia S (100 pz)', 'ic_ppe', 'GLV-NIT-S', 'scatola', 10, 24, 'sup_2', 6.9, 540, 'Magazzino A1', 4],
    ['Guanti in nitrile taglia M (100 pz)', 'ic_ppe', 'GLV-NIT-M', 'scatola', 12, 8, 'sup_2', 6.9, 600, 'Magazzino A1', 6],
    ['Mascherine chirurgiche tipo IIR (50 pz)', 'ic_ppe', 'MSK-IIR', 'scatola', 8, 19, 'sup_2', 5.5, 700, 'Magazzino A1', 3],
    ['Mascherine FFP2 (20 pz)', 'ic_ppe', 'MSK-FFP2', 'scatola', 5, 11, 'sup_2', 12, 800, 'Magazzino A1', 1],
    ['Visiere protettive monouso (10 pz)', 'ic_ppe', 'VIS-10', 'confezione', 4, 3, 'sup_2', 9.5, null, 'Magazzino A1', 1],
    ['Camici monouso TNT (10 pz)', 'ic_ppe', 'CAM-TNT', 'confezione', 4, 9, 'sup_2', 14, null, 'Magazzino A2', 1],
    ['Composito universale A2 (siringa 4 g)', 'ic_mat', 'CMP-A2', 'siringa', 6, 9, 'sup_1', 38, 210, 'Sala 2 – cassettiera', 1],
    ['Composito universale A3 (siringa 4 g)', 'ic_mat', 'CMP-A3', 'siringa', 6, 4, 'sup_1', 38, 45, 'Sala 2 – cassettiera', 1],
    ['Composito flow A2 (2 g)', 'ic_mat', 'FLW-A2', 'siringa', 4, 7, 'sup_1', 27, 300, 'Sala 2 – cassettiera', 1],
    ['Adesivo universale (5 ml)', 'ic_mat', 'ADH-UNI', 'flacone', 3, 5, 'sup_1', 92, 160, 'Sala 2 – cassettiera', 0.5],
    ['Acido ortofosforico 37% (siringhe)', 'ic_mat', 'ETCH-37', 'confezione', 3, 6, 'sup_1', 18, 400, 'Sala 2 – cassettiera', 0.5],
    ['Cemento vetroionomerico', 'ic_mat', 'GIC-01', 'confezione', 2, 0, 'sup_1', 64, 120, 'Sala 1 – cassettiera', 0.3],
    ['Guttaperca coni assortiti', 'ic_mat', 'GP-ASS', 'confezione', 4, 12, 'sup_1', 21, 500, 'Sala 2 – endo', 0.5],
    ['Lime endodontiche NiTi (6 pz)', 'ic_instr', 'NITI-6', 'blister', 8, 6, 'sup_1', 48, null, 'Sala 2 – endo', 1.5],
    ['Frese diamantate assortite (5 pz)', 'ic_instr', 'FRS-DIA', 'confezione', 6, 14, 'sup_1', 32, null, 'Sterilizzazione', 1],
    ['Alginato per impronte (453 g)', 'ic_mat', 'ALG-453', 'busta', 4, 7, 'sup_1', 14.5, 260, 'Laboratorio', 1],
    ['Silicone per impronte A-silicone', 'ic_mat', 'PVS-01', 'kit', 2, 3, 'sup_1', 86, 30, 'Laboratorio', 0.3],
    ['Carta articolare (200 fogli)', 'ic_mat', 'ART-200', 'confezione', 3, 8, 'sup_1', 9.8, null, 'Sala 1 – cassettiera', 0.3],
    ['Aghi per carpule 30G corti (100 pz)', 'ic_med', 'NDL-30G', 'scatola', 4, 7, 'sup_3', 16, 900, 'Magazzino B1', 1],
    ['Rulli di cotone (500 pz)', 'ic_med', 'COT-500', 'confezione', 4, 10, 'sup_2', 6.2, null, 'Magazzino B1', 1],
    ['Aspirasaliva monouso (100 pz)', 'ic_med', 'ASP-100', 'confezione', 6, 4, 'sup_2', 5.9, null, 'Magazzino B1', 2],
    ['Bavaglini monouso (500 pz)', 'ic_med', 'BAV-500', 'confezione', 3, 6, 'sup_2', 24, null, 'Magazzino B1', 0.5],
    ['Bicchieri monouso (100 pz)', 'ic_med', 'BIC-100', 'confezione', 5, 15, 'sup_2', 2.4, null, 'Magazzino B1', 2],
    ['Filo di sutura 4/0 riassorbibile (12 pz)', 'ic_med', 'SUT-40', 'confezione', 3, 2, 'sup_3', 54, 75, 'Sala Chirurgica', 0.3],
    ['Spugne emostatiche in collagene (10 pz)', 'ic_med', 'EMO-10', 'confezione', 2, 4, 'sup_3', 38, 40, 'Sala Chirurgica', 0.2],
    ['Buste per sterilizzazione 90x260 (200 pz)', 'ic_clean', 'STR-90', 'scatola', 4, 9, 'sup_2', 13, null, 'Sterilizzazione', 1],
    ['Disinfettante superfici alcolico (1 l)', 'ic_clean', 'DIS-SUP', 'flacone', 6, 11, 'sup_2', 8.4, 380, 'Sterilizzazione', 1.5],
    ['Detergente enzimatico strumenti (1 l)', 'ic_clean', 'ENZ-01', 'flacone', 3, 2, 'sup_2', 19, 280, 'Sterilizzazione', 0.5],
    ['Salviette disinfettanti (120 pz)', 'ic_clean', 'SLV-120', 'barattolo', 6, 13, 'sup_2', 7.5, 420, 'Sterilizzazione', 2],
    ['Indicatori chimici classe 4 (250 pz)', 'ic_clean', 'IND-C4', 'confezione', 2, 3, 'sup_2', 29, 150, 'Sterilizzazione', 0.3],
    ['Protezioni monouso per sensore RX (500 pz)', 'ic_equip', 'RXS-500', 'confezione', 2, 3, 'sup_1', 39, null, 'Sala 1', 0.3],
    ['Lampade di ricambio per riunito', 'ic_equip', 'LMP-RIU', 'pezzo', 2, 2, 'sup_1', 45, null, 'Magazzino C', 0],
    ['Carta A4 (500 fogli)', 'ic_office', 'A4-500', 'risma', 10, 26, 'sup_5', 4.2, null, 'Segreteria', 2],
    ['Toner stampante segreteria', 'ic_office', 'TNR-01', 'cartuccia', 2, 1, 'sup_5', 68, null, 'Segreteria', 0.1],
    ['Buste intestate (100 pz)', 'ic_office', 'BST-100', 'confezione', 2, 5, 'sup_5', 18, null, 'Segreteria', 0.1],
  ]
  const inventory: InventoryItem[] = []
  const movements: StockMovement[] = []
  let mvC = 0
  const movStart = addDays(today0, -120)
  INV.forEach(([name, categoryId, sku, unit, minStock, target, supplierId, unitCost, expDays, location, weekly], i) => {
    const id = `inv_${i + 1}`
    // Ricostruzione dello storico: inventario iniziale, scarichi settimanali, riordini.
    let qty = target + Math.round(weekly * 17) + int(0, 3)
    const restocks: { at: Date; qty: number }[] = []
    if (weekly > 0) {
      const totalOut = Math.round(weekly * 17)
      const reorder = Math.max(minStock, Math.round(totalOut / 2))
      qty = Math.max(target + totalOut - reorder, totalOut + 1)
      restocks.push({ at: addDays(movStart, int(45, 70)), qty: reorder })
    }
    let balance = qty
    movements.push({ id: `mv_${++mvC}`, itemType: 'inventory', itemId: id, type: 'adjustment', delta: qty, balanceAfter: balance, at: movStart.toISOString(), staffId: 'st_ricci', reason: 'Inventario iniziale' })
    const events: { at: Date; delta: number; reason: string; type: 'in' | 'out'; ref?: string }[] = []
    restocks.forEach((r) => events.push({ at: r.at, delta: r.qty, reason: 'Ricevimento merce da ordine', type: 'in' }))
    if (weekly > 0) {
      for (let w = 1; w <= 17; w++) {
        const at = addDays(movStart, w * 7 - int(0, 2))
        if (at > now) break
        const q = Math.max(0, Math.round(weekly + (rnd() - 0.5) * weekly))
        if (q) events.push({ at, delta: -q, reason: pick(['Consumo settimanale ambulatori', 'Utilizzo in sala', 'Scarico per sterilizzazione']), type: 'out' })
      }
    }
    events.sort((a, b) => a.at.getTime() - b.at.getTime())
    for (const e of events) {
      if (balance + e.delta < 0) continue
      balance += e.delta
      movements.push({ id: `mv_${++mvC}`, itemType: 'inventory', itemId: id, type: e.type, delta: e.delta, balanceAfter: balance, at: e.at.toISOString(), staffId: e.type === 'in' ? 'st_ricci' : pick(['st_conti', 'st_moretti', 'st_ricci']), reason: e.reason })
    }
    // Allineamento finale al valore obiettivo (conteggio fisico)
    if (balance !== target) {
      const delta = target - balance
      balance = target
      movements.push({ id: `mv_${++mvC}`, itemType: 'inventory', itemId: id, type: delta > 0 ? 'in' : 'out', delta, balanceAfter: balance, at: addDays(today0, -int(1, 6)).toISOString(), staffId: delta > 0 ? 'st_ricci' : 'st_conti', reason: delta > 0 ? 'Ricevimento merce da ordine' : 'Utilizzo in sala' })
    }
    inventory.push({
      id, code: `MAG-${String(i + 1).padStart(4, '0')}`, name, categoryId, sku, quantity: balance, unit, minStock, supplierId, unitCost,
      expiry: expDays == null ? undefined : toISODate(addDays(today0, expDays)), location, archived: false,
    })
  })

  /* Farmaci */
  type Med = [string, string, string, string, string, number, number, string, number, string, number]
  const MEDS: Med[] = [
    ['Articaina 4% con adrenalina 1:100.000', 'Articaina cloridrato + adrenalina', 'Septanest (es.)', 'Tubofiala 1,7 ml', '40 mg/ml', 140, 100, 'LOT-A2611', 220, 'Conservare sotto 25 °C, al riparo dalla luce', 0.42],
    ['Articaina 4% con adrenalina 1:200.000', 'Articaina cloridrato + adrenalina', 'Ubistesin (es.)', 'Tubofiala 1,7 ml', '40 mg/ml', 60, 50, 'LOT-B1180', 40, 'Conservare sotto 25 °C, al riparo dalla luce', 0.45],
    ['Mepivacaina 3% senza vasocostrittore', 'Mepivacaina cloridrato', 'Carbocaina (es.)', 'Tubofiala 1,8 ml', '30 mg/ml', 34, 50, 'LOT-M3302', 300, 'Conservare sotto 25 °C', 0.38],
    ['Lidocaina 2% con adrenalina', 'Lidocaina cloridrato + adrenalina', 'Xylocaina (es.)', 'Tubofiala 1,8 ml', '20 mg/ml', 0, 20, 'LOT-L0098', 150, 'Conservare sotto 25 °C', 0.36],
    ['Anestetico topico gel benzocaina 20%', 'Benzocaina', 'Generico', 'Gel 30 g', '20%', 4, 2, 'LOT-T7781', -12, 'Temperatura ambiente', 7.9],
    ['Clorexidina digluconato 0,2% collutorio', 'Clorexidina digluconato', 'Generico', 'Flacone 200 ml', '0,2%', 18, 10, 'LOT-C2201', 25, 'Temperatura ambiente', 3.2],
    ['Clorexidina gel 1%', 'Clorexidina digluconato', 'Generico', 'Tubo 30 g', '1%', 12, 6, 'LOT-CG554', 410, 'Temperatura ambiente', 4.6],
    ['Idrossido di calcio pasta', 'Idrossido di calcio', 'Generico', 'Siringa 2 g', '—', 9, 4, 'LOT-IC090', 380, 'Temperatura ambiente', 11.5],
    ['Ipoclorito di sodio 5,25%', 'Sodio ipoclorito', 'Generico', 'Flacone 500 ml', '5,25%', 5, 4, 'LOT-NA525', 52, 'Al riparo da luce e calore', 6.8],
    ['Adrenalina 1 mg/ml (kit emergenza)', 'Adrenalina', 'Generico', 'Fiala 1 ml', '1 mg/ml', 3, 3, 'LOT-EM001', 95, 'Kit emergenza – controllo mensile', 2.9],
    ['Ossigeno medicale (bombola 2 l)', 'Ossigeno', 'Generico', 'Bombola', '—', 1, 1, 'LOT-OX221', 540, 'Kit emergenza – in posizione verticale', 48],
  ]
  const medicines: Medicine[] = MEDS.map(([name, activeIngredient, brand, form, strength, quantity, minStock, batch, expDays, storage, unitCost], i) => ({
    id: `med_${i + 1}`, code: `FAR-${String(i + 1).padStart(3, '0')}`, name, activeIngredient, brand, form, strength, quantity, unit: form.split(' ')[0].toLowerCase(),
    minStock, batch, expiry: toISODate(addDays(today0, expDays)), supplierId: 'sup_3', storage, unitCost, archived: false,
  }))
  for (const m of medicines) {
    movements.push({ id: `mv_${++mvC}`, itemType: 'medicine', itemId: m.id, type: 'adjustment', delta: m.quantity, balanceAfter: m.quantity, at: movStart.toISOString(), staffId: 'st_ricci', reason: 'Inventario iniziale' })
  }

  /* Ordini di acquisto */
  const purchaseOrders: PurchaseOrder[] = []
  const poDefs: { sup: string; status: PurchaseOrder['status']; daysAgo: number; lines: [string, number][] }[] = [
    { sup: 'sup_2', status: 'received', daysAgo: 62, lines: [['inv_1', 20], ['inv_2', 30], ['inv_3', 12]] },
    { sup: 'sup_1', status: 'received', daysAgo: 48, lines: [['inv_7', 8], ['inv_8', 8], ['inv_14', 10]] },
    { sup: 'sup_3', status: 'received', daysAgo: 35, lines: [['inv_19', 6], ['inv_24', 4]] },
    { sup: 'sup_5', status: 'received', daysAgo: 30, lines: [['inv_33', 20], ['inv_34', 2]] },
    { sup: 'sup_2', status: 'partially_received', daysAgo: 9, lines: [['inv_21', 10], ['inv_26', 6], ['inv_28', 4]] },
    { sup: 'sup_1', status: 'ordered', daysAgo: 5, lines: [['inv_12', 3], ['inv_17', 3], ['inv_8', 6]] },
    { sup: 'sup_4', status: 'approved', daysAgo: 3, lines: [] },
    { sup: 'sup_2', status: 'pending', daysAgo: 1, lines: [['inv_2', 20], ['inv_5', 6]] },
    { sup: 'sup_5', status: 'draft', daysAgo: 0, lines: [['inv_34', 2]] },
    { sup: 'sup_3', status: 'cancelled', daysAgo: 80, lines: [['inv_24', 3]] },
  ]
  poDefs.forEach((def, i) => {
    const created = addDays(today0, -def.daysAgo)
    created.setHours(10, 30)
    const lines = def.lines.length
      ? def.lines.map(([itemId, qty], k) => {
          const it = inventory.find((x) => x.id === itemId)!
          const received = def.status === 'received' ? qty : def.status === 'partially_received' && k === 0 ? qty : 0
          return { id: `pol_${i}_${k}`, itemType: 'inventory' as const, itemId, description: it.name, qty, unitPrice: it.unitCost, receivedQty: received }
        })
      : [{ id: `pol_${i}_0`, itemType: 'medicine' as const, itemId: 'med_4', description: 'Lidocaina 2% con adrenalina', qty: 50, unitPrice: 0.36, receivedQty: 0 }]
    const flow: PurchaseOrder['status'][] = ['draft', 'pending', 'approved', 'ordered', 'partially_received', 'received']
    const upto = def.status === 'cancelled' ? ['draft', 'cancelled'] : flow.slice(0, flow.indexOf(def.status) + 1).filter((s) => !(s === 'partially_received' && def.status === 'received'))
    purchaseOrders.push({
      id: `po_${i + 1}`, code: `ODA-${now.getFullYear()}-${String(i + 1).padStart(3, '0')}`, supplierId: def.sup, status: def.status,
      createdAt: created.toISOString(), expectedAt: toISODate(addDays(created, 7)), lines,
      notes: i === 6 ? 'Ordine farmaci per riassortimento anestetici.' : '', createdBy: 'st_ricci',
      history: upto.map((s, k) => ({ at: addDays(created, Math.min(k, def.daysAgo)).toISOString(), status: s as PurchaseOrder['status'], by: s === 'approved' ? 'st_greco' : 'st_ricci' })),
    })
  })
  // Collega i movimenti di carico agli ordini ricevuti
  for (const po of purchaseOrders.filter((p) => p.status === 'received' || p.status === 'partially_received')) {
    for (const l of po.lines.filter((x) => x.receivedQty > 0)) {
      const mv = movements.filter((m) => m.itemId === l.itemId && m.type === 'in').pop()
      if (mv && !mv.reference) mv.reference = po.code
    }
  }

  /* Attrezzature */
  const equipment: Equipment[] = [
    ['Riunito odontoiatrico', 'Serie Classe 7 (es.)', 'RIU-2019-0041', 'room_1', 2019, 38000],
    ['Riunito odontoiatrico', 'Serie Classe 7 (es.)', 'RIU-2021-0187', 'room_2', 2021, 39500],
    ['Riunito chirurgico', 'Serie Surgery (es.)', 'RIU-2023-0350', 'room_3', 2023, 42000],
    ['Riunito per igiene', 'Serie Compact (es.)', 'RIU-2020-0099', 'room_4', 2020, 29000],
    ['Autoclave classe B', '22 litri', 'AUT-22-77812', undefined, 2022, 6800],
    ['Termodisinfettore', 'Lavastrumenti', 'TDS-55-1290', undefined, 2022, 7900],
    ['Ortopantomografo digitale 2D/3D', 'CBCT', 'OPT-3D-5531', undefined, 2021, 54000],
    ['Scanner intraorale', 'Scanner 3D', 'SCN-IO-8821', 'room_1', 2024, 21000],
    ['Microscopio operatorio', 'Ottica apocromatica', 'MIC-0091', 'room_2', 2022, 18500],
    ['Lampada fotopolimerizzante LED', 'LED cordless', 'LMP-4410', 'room_2', 2023, 890],
    ['Ablatore piezoelettrico', 'Piezo', 'ABL-2271', 'room_4', 2021, 2400],
    ['Compressore odontoiatrico', 'Senza olio, 3 postazioni', 'CMP-3P-118', undefined, 2019, 4600],
    ['Defibrillatore DAE', 'Semiautomatico', 'DAE-0003', undefined, 2023, 1450],
  ].map(([name, model, serial, roomId, year, value], i) => {
    const last = addDays(today0, -int(20, 200))
    const next = addDays(last, pick([180, 365]))
    return {
      id: `eq_${i + 1}`, code: `ATT-${String(i + 1).padStart(3, '0')}`, name: name as string, model: model as string, serial: serial as string,
      roomId: roomId as string | undefined, purchaseDate: `${year}-0${int(1, 9)}-15`, lastMaintenance: toISODate(last), nextMaintenance: toISODate(next),
      status: i === 9 ? 'maintenance' : i === 11 && chance(0.5) ? 'operational' : 'operational', value: value as number,
      notes: i === 4 ? 'Test Bowie-Dick e Helix giornalieri registrati nel registro di sterilizzazione.' : i === 12 ? 'Verifica piastre e batteria mensile.' : '',
    } satisfies Equipment
  })
  equipment[9].status = 'maintenance'
  equipment[9].notes = 'Batteria in sostituzione presso il centro assistenza.'

  /* Fatture e pagamenti */
  const settings = defaultSettings(now.getFullYear())
  const invoices: Invoice[] = []
  const payments: Payment[] = []
  const invCounterByYear: Record<number, number> = {}
  let payC = 0
  const completed = appointments.filter((a) => a.status === 'completed').sort((a, b) => a.start.localeCompare(b.start))
  for (const a of completed) {
    const tr = tById.get(a.treatmentId!)!
    // Trattamenti ortodontici e chirurgia/implantologia: preventivo pagato a rate → una sola fattura per prestazione
    const price = tr.price
    if (price <= 0) continue
    const d = new Date(a.start)
    const y = d.getFullYear()
    invCounterByYear[y] = (invCounterByYear[y] || 0) + 1
    const num = `${settings.invoice.prefix}-${y}/${String(invCounterByYear[y]).padStart(4, '0')}`
    const issue = toISODate(d)
    const ageDays = Math.round((today0.getTime() - startOfDay(d).getTime()) / 86400000)
    const longTerm = price >= 600
    const due = toISODate(addDays(d, longTerm ? 30 : 15))
    const discount = chance(0.08) ? 10 : 0
    const lines = [{ id: `il_${a.id}`, kind: 'treatment' as const, refId: tr.id, description: tr.name, qty: 1, unitPrice: price, discountPct: discount, vatRateId: 'vat_ex10' }]
    const net = round2(price * (1 - discount / 100))
    const stamp = net > settings.invoice.stampDutyThreshold ? settings.invoice.stampDutyAmount : 0
    const total = net + stamp
    const inv: Invoice = { id: `inv_${a.id}`, number: num, patientId: a.patientId, issueDate: issue, dueDate: due, status: 'issued', lines, notes: '', createdBy: 'st_ferri', createdAt: a.completedAt!, appointmentId: a.id, stampDuty: stamp }
    invoices.push(inv)
    // Pagamenti: la maggior parte saldata subito; i più recenti/alti possono essere aperti o parziali
    const method: PaymentMethod = pickWeighted([['card', 55], ['bank_transfer', 20], ['cash', 22], ['other', 3]] as const)
    const r = rnd()
    const openProb = ageDays < 45 ? 0.1 : ageDays < 120 ? 0.025 : 0.002
    if (r < openProb) {
      if (longTerm && chance(0.6)) {
        const part = round2(total * pick([0.3, 0.4, 0.5]))
        payments.push({ id: `pay_${++payC}`, code: `PAG-${String(payC).padStart(5, '0')}`, invoiceId: inv.id, patientId: a.patientId, date: issue, amount: part, method, reference: method === 'bank_transfer' ? `CRO ${int(10000000, 99999999)}` : '', recordedBy: 'st_ferri', createdAt: a.completedAt! })
      }
      continue
    }
    if (longTerm && chance(0.5)) {
      const first = round2(total * 0.5)
      payments.push({ id: `pay_${++payC}`, code: `PAG-${String(payC).padStart(5, '0')}`, invoiceId: inv.id, patientId: a.patientId, date: issue, amount: first, method, reference: '', recordedBy: 'st_ferri', createdAt: a.completedAt! })
      const second = addDays(d, int(10, 28))
      if (second <= now) payments.push({ id: `pay_${++payC}`, code: `PAG-${String(payC).padStart(5, '0')}`, invoiceId: inv.id, patientId: a.patientId, date: toISODate(second), amount: round2(total - first), method: 'bank_transfer', reference: `CRO ${int(10000000, 99999999)}`, recordedBy: 'st_villa', createdAt: second.toISOString() })
    } else {
      payments.push({ id: `pay_${++payC}`, code: `PAG-${String(payC).padStart(5, '0')}`, invoiceId: inv.id, patientId: a.patientId, date: issue, amount: total, method, reference: method === 'bank_transfer' ? `CRO ${int(10000000, 99999999)}` : method === 'card' ? `POS ${int(100000, 999999)}` : '', recordedBy: 'st_ferri', createdAt: a.completedAt! })
    }
  }
  settings.invoice.nextNumber = (invCounterByYear[now.getFullYear()] || 0) + 1
  // Una bozza
  const draftPat = activePatients[3]
  invoices.push({ id: 'inv_draft_1', number: '', patientId: draftPat.id, issueDate: toISODate(today0), dueDate: toISODate(addDays(today0, 30)), status: 'draft', lines: [{ id: 'il_d1', kind: 'treatment', refId: 'tr_whitening', description: 'Sbiancamento professionale', qty: 1, unitPrice: 350, discountPct: 0, vatRateId: 'vat_ex10' }, { id: 'il_d2', kind: 'custom', description: 'Kit sbiancamento domiciliare', qty: 1, unitPrice: 45, discountPct: 0, vatRateId: 'vat_22' }], notes: 'Da emettere a fine trattamento.', createdBy: 'st_ferri', createdAt: now.toISOString(), stampDuty: 0 })

  /* Spese */
  const expenses: Expense[] = []
  let exC = 0
  const addExp = (date: Date, category: Expense['category'], description: string, amount: number, method: PaymentMethod = 'bank_transfer', supplierId?: string) => {
    if (date > now) return
    expenses.push({ id: `exp_${++exC}`, code: `SPE-${String(exC).padStart(4, '0')}`, date: toISODate(date), category, description, amount: round2(amount), supplierId, method, reference: '', recordedBy: 'st_villa' })
  }
  for (let m = new Date(historyStart); m <= now; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const label = m.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })
    addExp(new Date(m.getFullYear(), m.getMonth(), 5), 'rent', `Canone di locazione — ${label}`, 4800)
    addExp(new Date(m.getFullYear(), m.getMonth(), 27), 'staff', `Retribuzioni e contributi — ${label}`, 21500 + int(-600, 900))
    addExp(new Date(m.getFullYear(), m.getMonth(), 18), 'utilities', `Energia elettrica e gas — ${label}`, 520 + int(0, 380) + ([0, 1, 11].includes(m.getMonth()) ? 260 : 0))
    addExp(new Date(m.getFullYear(), m.getMonth(), 20), 'utilities', `Telefonia e connettività — ${label}`, 89)
    addExp(new Date(m.getFullYear(), m.getMonth(), 10), 'supplier', `Materiali di consumo — ${label}`, 2400 + int(0, 1500), 'bank_transfer', pick(['sup_1', 'sup_2']))
    addExp(new Date(m.getFullYear(), m.getMonth(), 14), 'supplier', `Laboratorio odontotecnico — ${label}`, 3200 + int(0, 2400), 'bank_transfer', 'sup_6')
    addExp(new Date(m.getFullYear(), m.getMonth(), 22), 'other', `Software gestionale e consulenza fiscale — ${label}`, 640)
    if (m.getMonth() % 3 === 0) addExp(new Date(m.getFullYear(), m.getMonth(), 12), 'equipment', 'Manutenzione programmata attrezzature', 750 + int(0, 900))
    if (m.getMonth() === 2) addExp(new Date(m.getFullYear(), m.getMonth(), 8), 'other', 'Polizza RC professionale (annuale)', 2900)
  }
  addExp(addDays(today0, -40), 'equipment', 'Acquisto lampada fotopolimerizzante', 890, 'card')
  addExp(addDays(today0, -12), 'supplier', 'Componentistica implantare', 1860, 'bank_transfer', 'sup_4')

  /* Prescrizioni */
  const prescriptions: Prescription[] = []
  let rxC = 0
  const rxAppts = completed.filter((a) => ['tr_ext', 'tr_wisdom', 'tr_surgext', 'tr_implant', 'tr_endo3'].includes(a.treatmentId!)).slice(-55)
  for (const a of rxAppts) {
    rxC++
    const p = patients.find((x) => x.id === a.patientId)!
    const penAllergy = p.allergies.includes('Penicillina')
    const nsaidAllergy = p.allergies.includes('FANS (ibuprofene)')
    const items = [] as Prescription['items']
    if (a.treatmentId !== 'tr_endo3') {
      items.push(penAllergy
        ? { id: `rxi_${rxC}a`, medicineName: 'Clindamicina 300 mg capsule', dosage: '1 capsula', frequency: 'ogni 8 ore', duration: '6 giorni', instructions: 'Assumere a stomaco pieno.' }
        : { id: `rxi_${rxC}a`, medicineName: 'Amoxicillina + acido clavulanico 875/125 mg', dosage: '1 compressa', frequency: 'ogni 12 ore', duration: '6 giorni', instructions: 'Iniziare la sera dell’intervento.' })
    }
    items.push(nsaidAllergy
      ? { id: `rxi_${rxC}b`, medicineName: 'Paracetamolo 1000 mg compresse', dosage: '1 compressa', frequency: 'al bisogno, max 3 al giorno', duration: '3 giorni', instructions: 'Intervallo minimo 6 ore.' }
      : { id: `rxi_${rxC}b`, medicineName: 'Ibuprofene 600 mg compresse', dosage: '1 compressa', frequency: 'al bisogno, max 2 al giorno', duration: '3 giorni', instructions: 'Assumere dopo i pasti.' })
    items.push({ id: `rxi_${rxC}c`, medicineId: 'med_6', medicineName: 'Clorexidina digluconato 0,2% collutorio', dosage: '10 ml', frequency: '2 volte al giorno', duration: '10 giorni', instructions: 'Sciacqui di 1 minuto, a partire dal giorno successivo.' })
    const old = (nowMs - new Date(a.start).getTime()) / 86400000 > 14
    prescriptions.push({ id: `rx_${rxC}`, code: `RIC-${String(rxC).padStart(4, '0')}`, patientId: a.patientId, dentistId: a.dentistId, items, date: toISODate(new Date(a.start)), status: old ? 'completed' : 'active', notes: '', createdAt: a.completedAt!, approvedAt: a.completedAt! })
  }
  const lastPat = activePatients[7]
  prescriptions.push({ id: `rx_${++rxC}`, code: `RIC-${String(rxC).padStart(4, '0')}`, patientId: lastPat.id, dentistId: 'st_bernardi', items: [{ id: 'rxi_d1', medicineName: 'Clorexidina gel 1%', medicineId: 'med_7', dosage: 'Applicazione locale', frequency: '2 volte al giorno', duration: '7 giorni', instructions: 'Applicare sulla gengiva dopo l’igiene orale.' }], date: toISODate(today0), status: 'draft', notes: 'Da confermare dopo il controllo.', createdAt: now.toISOString() })

  /* Assenze */
  const leaves: Leave[] = [
    { id: 'lv_1', staffId: 'st_moretti', type: 'malattia', from: toISODate(addDays(today0, -3)), to: toISODate(addDays(today0, 4)), status: 'approved', requestedAt: addDays(today0, -3).toISOString(), decidedBy: 'st_greco', note: 'Certificato medico ricevuto.' },
    { id: 'lv_2', staffId: 'st_bernardi', type: 'formazione', from: toISODate(addDays(today0, 15)), to: toISODate(addDays(today0, 16)), status: 'approved', requestedAt: addDays(today0, -20).toISOString(), decidedBy: 'st_marchetti', note: 'Corso di aggiornamento in endodonzia.' },
    { id: 'lv_3', staffId: 'st_ferri', type: 'ferie', from: toISODate(addDays(today0, 22)), to: toISODate(addDays(today0, 26)), status: 'pending', requestedAt: addDays(today0, -1).toISOString(), note: 'Ferie natalizie.' },
    { id: 'lv_4', staffId: 'st_conti', type: 'permesso', from: toISODate(addDays(today0, 6)), to: toISODate(addDays(today0, 6)), status: 'pending', requestedAt: addDays(today0, -2).toISOString(), note: 'Visita medica (mezza giornata).' },
    { id: 'lv_5', staffId: 'st_galli', type: 'ferie', from: toISODate(addDays(today0, -70)), to: toISODate(addDays(today0, -66)), status: 'approved', requestedAt: addDays(today0, -100).toISOString(), decidedBy: 'st_greco' },
  ]

  /* Notifiche */
  const recentPatients = patients.filter((p) => p.registeredAt >= toISODate(addDays(today0, -6))).slice(-3)
  const upcomingToday = appointments.filter((a) => a.start > now.toISOString() && a.start.slice(0, 10) <= toISODate(addDays(today0, 1))).slice(0, 2)
  const pname = (id: string) => { const p = patients.find((x) => x.id === id)!; return `${p.firstName} ${p.lastName}` }
  const notifications: AppNotification[] = [
    ...recentPatients.map((p, i) => ({ id: `ntf_p${i}`, category: 'patient_new' as const, title: 'Nuovo paziente registrato', body: `${p.firstName} ${p.lastName} è stato registrato in anagrafica.`, at: new Date(p.registeredAt + 'T09:30:00').toISOString(), read: i > 0, link: `/patients/${p.id}` })),
    ...upcomingToday.map((a, i) => ({ id: `ntf_r${i}`, category: 'appointment_reminder' as const, title: 'Promemoria da gestire', body: `Promemoria per ${pname(a.patientId)} (${new Date(a.start).toLocaleString('it-IT', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}) non ancora inviato.`, at: addMinutes(now, -30 - i * 50).toISOString(), read: false, link: `/appointments?open=${a.id}` })),
    { id: 'ntf_lv', category: 'leave_request', title: 'Richiesta di ferie', body: 'Giulia Ferri ha richiesto ferie dal ' + new Date(leaves[2].from).toLocaleDateString('it-IT') + '.', at: leaves[2].requestedAt, read: false, link: '/staff?tab=leave' },
    { id: 'ntf_lv2', category: 'leave_request', title: 'Richiesta di permesso', body: 'Anna Conti ha richiesto un permesso per visita medica.', at: leaves[3].requestedAt, read: true, link: '/staff?tab=leave' },
  ]
  const cancelledRecent = appointments.filter((a) => a.status === 'cancelled' && a.cancelledAt && a.cancelledAt > addDays(today0, -4).toISOString()).slice(-2)
  cancelledRecent.forEach((a, i) => notifications.push({ id: `ntf_c${i}`, category: 'appointment_cancelled', title: 'Appuntamento annullato', body: `${pname(a.patientId)} ha annullato l’appuntamento del ${new Date(a.start).toLocaleDateString('it-IT')}.`, at: a.cancelledAt!, read: i === 0, link: `/appointments?open=${a.id}` }))

  /* Audit iniziale */
  const audit: AuditEntry[] = []
  let auC = 0
  const au = (minsAgo: number, userId: string, action: string, module: string, recordLabel?: string, recordId?: string, details?: string) =>
    audit.push({ id: `aud_${++auC}`, at: addMinutes(now, -minsAgo).toISOString(), userId, action, module, recordLabel, recordId, details })
  au(60 * 24 * 6, 'usr_marchetti', 'Accesso', 'Autenticazione')
  au(60 * 24 * 5, 'usr_greco', 'Ruolo modificato', 'Ruoli e permessi', 'Segreteria', 'receptionist', 'Aggiunto permesso: Registrare pagamenti')
  au(60 * 24 * 4, 'usr_ferri', 'Paziente registrato', 'Pazienti', recentPatients[0] ? `${recentPatients[0].firstName} ${recentPatients[0].lastName}` : undefined, recentPatients[0]?.id)
  au(60 * 24 * 3, 'usr_villa', 'Esportazione CSV', 'Report', 'Fatture del mese', undefined, 'Esportati dati finanziari')
  au(60 * 24 * 2, 'usr_ricci', 'Ordine approvato', 'Fornitori', purchaseOrders[6].code, purchaseOrders[6].id)
  au(60 * 30, 'usr_bernardi', 'Cartella clinica consultata', 'Cartella clinica', `${activePatients[7].firstName} ${activePatients[7].lastName}`, activePatients[7].id)
  au(60 * 5, 'usr_ferri', 'Accesso', 'Autenticazione')
  au(60 * 2, 'usr_conti', 'Scarico magazzino', 'Magazzino', inventory[1].name, inventory[1].id, 'Utilizzo in sala: -2')
  au(40, 'usr_ferri', 'Appuntamento confermato', 'Appuntamenti')

  return {
    meta: { seededAt: now.toISOString(), version: DB_VERSION },
    roles: DEFAULT_ROLES.map((r) => ({ ...r, permissions: [...r.permissions] })),
    users, staff, leaves, holidays, rooms: ROOMS.map((r) => ({ ...r })),
    patients, appointments,
    treatmentCategories: CATEGORIES.map((c) => ({ ...c })), treatments: TREATMENTS.map((t) => ({ ...t })),
    planItems, toothRecords, clinicalNotes, documents,
    medicines, prescriptions, inventoryCategories, inventory, movements, suppliers, purchaseOrders, equipment,
    invoices, payments, expenses, notifications, audit, settings,
  }
}

