import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Boxes, Building2, CalendarClock, DatabaseZap, DoorOpen, ImagePlus, Pencil, Plus, Receipt, ShieldCheck, Trash2 } from 'lucide-react'
import type { CommunicationChannel, Room, Settings, VatRate } from '@/types'
import { useDB } from '@/store/db'
import { PageHeader } from '@/components/common/PageHeader'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Callout } from '@/components/ui/Feedback'
import { Field, Input, Select, Switch, Textarea, Checkbox } from '@/components/ui/Form'
import { Modal } from '@/components/ui/Overlay'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { communicationChannel } from '@/lib/labels'
import { resetDemoData, saveInventoryCategory, saveRoom, updateSettings } from '@/services/admin'
import { uid } from '@/utils/id'
import { WEEKDAYS_LONG } from '@/utils/date'
import { cn } from '@/utils/cn'

const SECTIONS = [
  { id: 'clinic', label: 'Studio', icon: Building2 },
  { id: 'billing', label: 'Fatturazione e IVA', icon: Receipt },
  { id: 'agenda', label: 'Agenda e promemoria', icon: CalendarClock },
  { id: 'rooms', label: 'Sale', icon: DoorOpen },
  { id: 'inventory', label: 'Magazzino', icon: Boxes },
  { id: 'privacy', label: 'Privacy e sicurezza', icon: ShieldCheck },
  { id: 'data', label: 'Dati demo', icon: DatabaseZap },
] as const
type SectionId = (typeof SECTIONS)[number]['id']

/** Bozza locale di una sezione delle impostazioni, con salvataggio esplicito */
function useSection<K extends keyof Settings>(key: K) {
  const value = useDB((s) => s.settings[key])
  const [draft, setDraft] = useState<Settings[K]>(value)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  useEffect(() => setDraft(value), [value])
  const dirty = JSON.stringify(draft) !== JSON.stringify(value)
  const save = async (validate?: (d: Settings[K]) => string | null) => {
    const err = validate?.(draft)
    if (err) return toast.error('Controlla i dati', err)
    setBusy(true)
    try { await updateSettings(key, draft); toast.success('Impostazioni salvate') } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  const set = <F extends keyof Settings[K]>(f: F, v: Settings[K][F]) => setDraft((d) => ({ ...d, [f]: v }))
  return { draft, set, setDraft, dirty, busy, save, reset: () => setDraft(value) }
}

function SaveBar({ dirty, busy, onSave, onReset }: { dirty: boolean; busy: boolean; onSave: () => void; onReset: () => void }) {
  return (
    <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
      {dirty && <span className="mr-auto text-xs text-warning-700">Modifiche non salvate</span>}
      <Button variant="ghost" disabled={!dirty} onClick={onReset}>Annulla</Button>
      <Button variant="primary" disabled={!dirty} loading={busy} onClick={onSave}>Salva modifiche</Button>
    </div>
  )
}

export default function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const section = (SECTIONS.find((s) => s.id === params.get('section'))?.id ?? 'clinic') as SectionId
  return (
    <div>
      <PageHeader title="Impostazioni" description="Configurazione dello studio e del gestionale" />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Sezioni impostazioni" className="flex gap-1 overflow-x-auto lg:flex-col">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" onClick={() => { params.set('section', s.id); setParams(params, { replace: true }) }} aria-current={section === s.id ? 'page' : undefined}
              className={cn('flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] whitespace-nowrap transition-colors', section === s.id ? 'bg-white font-medium text-ink shadow-card' : 'text-muted hover:bg-white/60 hover:text-ink')}>
              <s.icon className="size-4" />{s.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {section === 'clinic' && <ClinicSection />}
          {section === 'billing' && <BillingSection />}
          {section === 'agenda' && <AgendaSection />}
          {section === 'rooms' && <RoomsSection />}
          {section === 'inventory' && <InventorySection />}
          {section === 'privacy' && <PrivacySection />}
          {section === 'data' && <DataSection />}
        </div>
      </div>
    </div>
  )
}

function ClinicSection() {
  const { draft: c, set, dirty, busy, save, reset } = useSection('clinic')
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const onLogo = (f?: File) => {
    if (!f) return
    if (!f.type.startsWith('image/')) return toast.error('Formato non supportato', 'Carica un’immagine PNG, JPG o SVG.')
    if (f.size > 400_000) return toast.error('Immagine troppo grande', 'Usa un logo inferiore a 400 KB.')
    const r = new FileReader(); r.onload = () => set('logoDataUrl', String(r.result)); r.readAsDataURL(f)
  }
  return (
    <Card>
      <CardHeader title="Dati dello studio" description="Compaiono su fatture, prescrizioni e messaggi ai pazienti" />
      <CardBody className="space-y-5">
        <div className="flex items-center gap-4">
          <div className="grid size-16 place-items-center overflow-hidden rounded-xl border border-line bg-canvas">{c.logoDataUrl ? <img src={c.logoDataUrl} alt="Logo dello studio" className="size-full object-contain" /> : <ImagePlus className="size-5 text-muted" />}</div>
          <div className="flex gap-2">
            <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { onLogo(e.target.files?.[0]); e.target.value = '' }} />
            <Button size="sm" onClick={() => file.current?.click()}>Carica logo</Button>
            {c.logoDataUrl && <Button size="sm" variant="ghost" onClick={() => set('logoDataUrl', undefined)}>Rimuovi</Button>}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome dello studio" required>{(p) => <Input {...p} value={c.name} onChange={(e) => set('name', e.target.value)} />}</Field>
          <Field label="Ragione sociale">{(p) => <Input {...p} value={c.legalName} onChange={(e) => set('legalName', e.target.value)} />}</Field>
          <Field label="Indirizzo" className="sm:col-span-2">{(p) => <Input {...p} value={c.address} onChange={(e) => set('address', e.target.value)} />}</Field>
          <Field label="Città">{(p) => <Input {...p} value={c.city} onChange={(e) => set('city', e.target.value)} />}</Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="CAP">{(p) => <Input {...p} inputMode="numeric" maxLength={5} value={c.postalCode} onChange={(e) => set('postalCode', e.target.value)} />}</Field>
            <Field label="Provincia">{(p) => <Input {...p} maxLength={2} value={c.province} onChange={(e) => set('province', e.target.value.toUpperCase())} />}</Field>
          </div>
          <Field label="Telefono">{(p) => <Input {...p} type="tel" value={c.phone} onChange={(e) => set('phone', e.target.value)} />}</Field>
          <Field label="Cellulare / WhatsApp">{(p) => <Input {...p} type="tel" value={c.mobile} onChange={(e) => set('mobile', e.target.value)} />}</Field>
          <Field label="Email">{(p) => <Input {...p} type="email" value={c.email} onChange={(e) => set('email', e.target.value)} />}</Field>
          <Field label="PEC">{(p) => <Input {...p} type="email" value={c.pec} onChange={(e) => set('pec', e.target.value)} />}</Field>
          <Field label="Partita IVA" hint="Da inserire a cura dello studio">{(p) => <Input {...p} value={c.vatNumber} onChange={(e) => set('vatNumber', e.target.value)} />}</Field>
          <Field label="Codice fiscale">{(p) => <Input {...p} value={c.fiscalCode} onChange={(e) => set('fiscalCode', e.target.value.toUpperCase())} />}</Field>
        </div>
      </CardBody>
      <SaveBar dirty={dirty} busy={busy} onReset={reset} onSave={() => save((d) => (!d.name.trim() ? 'Il nome dello studio è obbligatorio.' : d.vatNumber && !/^(IT)?\d{11}$/i.test(d.vatNumber.replace(/\s/g, '')) ? 'Partita IVA non valida (11 cifre).' : d.postalCode && !/^\d{5}$/.test(d.postalCode) ? 'Il CAP deve avere 5 cifre.' : null))} />
    </Card>
  )
}

function BillingSection() {
  const tax = useSection('tax')
  const inv = useSection('invoice')
  const updRate = (id: string, patch: Partial<VatRate>) => tax.setDraft((d) => ({ ...d, vatRates: d.vatRates.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
  return (
    <div className="space-y-5">
      <Callout tone="warning" title="Configurazione fiscale da verificare">Aliquote, esenzioni e imposta di bollo sono parametri configurabili e non costituiscono consulenza fiscale. Il gestionale non sostituisce un servizio di fatturazione elettronica conforme (SdI) né l’invio al Sistema Tessera Sanitaria.</Callout>
      <Card>
        <CardHeader title="Aliquote IVA" description="Usate nelle righe di fattura" />
        <CardBody className="space-y-3">
          {tax.draft.vatRates.map((r) => (
            <div key={r.id} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[1fr_100px_1.4fr_32px] sm:items-end">
              <Field label="Descrizione">{(p) => <Input {...p} value={r.label} onChange={(e) => updRate(r.id, { label: e.target.value })} />}</Field>
              <Field label="Aliquota %">{(p) => <Input {...p} type="number" min={0} max={100} value={r.rate} onChange={(e) => updRate(r.id, { rate: Number(e.target.value) })} />}</Field>
              <Field label="Nota">{(p) => <Input {...p} value={r.note ?? ''} onChange={(e) => updRate(r.id, { note: e.target.value })} />}</Field>
              <IconButton size="sm" label={`Rimuovi ${r.label}`} className="mb-1" disabled={tax.draft.defaultTreatmentVatRateId === r.id || tax.draft.defaultProductVatRateId === r.id} onClick={() => tax.setDraft((d) => ({ ...d, vatRates: d.vatRates.filter((x) => x.id !== r.id) }))}><Trash2 className="size-4" /></IconButton>
            </div>
          ))}
          <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => tax.setDraft((d) => ({ ...d, vatRates: [...d.vatRates, { id: uid('vat'), label: 'Nuova aliquota', rate: 0 }] }))}>Aggiungi aliquota</Button>
          <div className="grid gap-4 pt-2 sm:grid-cols-2">
            <Field label="Aliquota predefinita per i trattamenti">{(p) => <Select {...p} value={tax.draft.defaultTreatmentVatRateId} onChange={(e) => tax.set('defaultTreatmentVatRateId', e.target.value)}>{tax.draft.vatRates.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select>}</Field>
            <Field label="Aliquota predefinita per i prodotti">{(p) => <Select {...p} value={tax.draft.defaultProductVatRateId} onChange={(e) => tax.set('defaultProductVatRateId', e.target.value)}>{tax.draft.vatRates.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</Select>}</Field>
          </div>
        </CardBody>
        <SaveBar dirty={tax.dirty} busy={tax.busy} onReset={tax.reset} onSave={() => tax.save((d) => (d.vatRates.some((r) => !r.label.trim() || r.rate < 0 || r.rate > 100) ? 'Ogni aliquota deve avere descrizione e percentuale tra 0 e 100.' : null))} />
      </Card>
      <Card>
        <CardHeader title="Numerazione e documenti" />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label="Prefisso">{(p) => <Input {...p} value={inv.draft.prefix} onChange={(e) => inv.set('prefix', e.target.value.toUpperCase())} />}</Field>
          <Field label="Prossimo numero" hint={`Anno ${inv.draft.year}`}>{(p) => <Input {...p} type="number" min={1} value={inv.draft.nextNumber} onChange={(e) => inv.set('nextNumber', Number(e.target.value))} />}</Field>
          <Field label="Termini di pagamento (giorni)">{(p) => <Input {...p} type="number" min={0} value={inv.draft.paymentTermsDays} onChange={(e) => inv.set('paymentTermsDays', Number(e.target.value))} />}</Field>
          <div className="sm:col-span-3"><Switch label="Applica l’imposta di bollo" description="Su fatture con importi esenti IVA oltre la soglia" checked={inv.draft.stampDutyEnabled} onChange={(v) => inv.set('stampDutyEnabled', v)} /></div>
          <Field label="Soglia (€)">{(p) => <Input {...p} type="number" step={0.01} disabled={!inv.draft.stampDutyEnabled} value={inv.draft.stampDutyThreshold} onChange={(e) => inv.set('stampDutyThreshold', Number(e.target.value))} />}</Field>
          <Field label="Importo bollo (€)">{(p) => <Input {...p} type="number" step={0.01} disabled={!inv.draft.stampDutyEnabled} value={inv.draft.stampDutyAmount} onChange={(e) => inv.set('stampDutyAmount', Number(e.target.value))} />}</Field>
          <Field label="Piè di pagina" className="sm:col-span-3">{(p) => <Textarea {...p} rows={2} value={inv.draft.footer} onChange={(e) => inv.set('footer', e.target.value)} />}</Field>
        </CardBody>
        <SaveBar dirty={inv.dirty} busy={inv.busy} onReset={inv.reset} onSave={() => inv.save((d) => (!d.prefix.trim() ? 'Indica un prefisso.' : d.nextNumber < 1 ? 'Numero non valido.' : null))} />
      </Card>
    </div>
  )
}

function AgendaSection() {
  const { draft: a, set, dirty, busy, save, reset } = useSection('appointments')
  const days = [1, 2, 3, 4, 5, 6, 0]
  return (
    <Card>
      <CardHeader title="Agenda e promemoria" />
      <CardBody className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Apertura">{(p) => <Input {...p} type="time" value={a.dayStart} onChange={(e) => set('dayStart', e.target.value)} />}</Field>
          <Field label="Chiusura">{(p) => <Input {...p} type="time" value={a.dayEnd} onChange={(e) => set('dayEnd', e.target.value)} />}</Field>
          <Field label="Intervallo slot">{(p) => <Select {...p} value={a.slotMinutes} onChange={(e) => set('slotMinutes', Number(e.target.value))}>{[5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} minuti</option>)}</Select>}</Field>
          <Field label="Durata predefinita">{(p) => <Select {...p} value={a.defaultDuration} onChange={(e) => set('defaultDuration', Number(e.target.value))}>{[15, 20, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minuti</option>)}</Select>}</Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">Giorni di apertura</legend>
          <div className="flex flex-wrap gap-2">
            {days.map((d) => { const on = a.workingDays.includes(d); return <button key={d} type="button" aria-pressed={on} onClick={() => set('workingDays', on ? a.workingDays.filter((x) => x !== d) : [...a.workingDays, d])} className={cn('rounded-lg border px-3 py-1.5 text-[13px]', on ? 'border-teal bg-teal-50 font-medium text-teal-700' : 'border-line text-muted hover:border-line-strong')}>{WEEKDAYS_LONG[d]}</button> })}
          </div>
        </fieldset>
        <div className="border-t border-line pt-5">
          <p className="mb-1 text-[13px] font-semibold">Promemoria ai pazienti</p>
          <Callout className="mb-4">Nessun provider SMS/WhatsApp/email è collegato. I messaggi vengono preparati in base a queste impostazioni e inviati manualmente dallo staff (link WhatsApp o email); il sistema non conferma la consegna.</Callout>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Prepara il promemoria con anticipo di">{(p) => <Select {...p} value={a.reminderHoursBefore} onChange={(e) => set('reminderHoursBefore', Number(e.target.value))}>{[24, 48, 72].map((h) => <option key={h} value={h}>{h} ore</option>)}</Select>}</Field>
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium">Canali preferiti</legend>
              <div className="flex flex-wrap gap-4 pt-1.5">
                {(Object.keys(communicationChannel) as CommunicationChannel[]).map((c) => <Checkbox key={c} label={communicationChannel[c]} checked={a.reminderChannels.includes(c)} onChange={(e) => set('reminderChannels', e.target.checked ? [...a.reminderChannels, c] : a.reminderChannels.filter((x) => x !== c))} />)}
              </div>
            </fieldset>
            <Field label="Testo di conferma" className="sm:col-span-2" hint="Segnaposto: {paziente}, {data}, {ora}, {medico}">{(p) => <Textarea {...p} rows={3} value={a.confirmationTemplate} onChange={(e) => set('confirmationTemplate', e.target.value)} />}</Field>
            <Field label="Testo del promemoria" className="sm:col-span-2" hint="Segnaposto: {paziente}, {data}, {ora}, {medico}">{(p) => <Textarea {...p} rows={3} value={a.reminderTemplate} onChange={(e) => set('reminderTemplate', e.target.value)} />}</Field>
          </div>
        </div>
      </CardBody>
      <SaveBar dirty={dirty} busy={busy} onReset={reset} onSave={() => save((d) => (d.dayEnd <= d.dayStart ? 'La chiusura deve essere successiva all’apertura.' : !d.workingDays.length ? 'Seleziona almeno un giorno di apertura.' : null))} />
    </Card>
  )
}

function RoomsSection() {
  const rooms = useDB((s) => s.rooms)
  const toast = useToast()
  const [edit, setEdit] = useState<Room | 'new' | null>(null)
  const [f, setF] = useState({ name: '', color: '#2A9D8F', active: true })
  useEffect(() => { if (edit) setF(edit === 'new' ? { name: '', color: '#2A9D8F', active: true } : { name: edit.name, color: edit.color, active: edit.active }) }, [edit])
  const submit = async () => { try { await saveRoom({ ...f, id: edit !== 'new' ? edit?.id : undefined }); toast.success('Sala salvata'); setEdit(null) } catch (e) { toast.fromError(e) } }
  return (
    <Card>
      <CardHeader title="Sale operative" description="Le sale non attive non sono prenotabili" actions={<Button size="sm" variant="primary" icon={<Plus className="size-3.5" />} onClick={() => setEdit('new')}>Nuova sala</Button>} />
      <ul className="divide-y divide-line">
        {rooms.map((r) => (
          <li key={r.id} className="flex items-center gap-3 px-5 py-3">
            <span className="size-3 rounded-full" style={{ background: r.color }} />
            <span className="flex-1 text-[13.5px] font-medium">{r.name}</span>
            {!r.active && <Badge>Non attiva</Badge>}
            <Switch label={`Sala ${r.name} attiva`} hideLabel checked={r.active} onChange={async (v) => { try { await saveRoom({ ...r, active: v }); toast.success(v ? 'Sala attivata' : 'Sala disattivata') } catch (e) { toast.fromError(e) } }} />
            <IconButton size="sm" label={`Modifica ${r.name}`} onClick={() => setEdit(r)}><Pencil className="size-4" /></IconButton>
          </li>
        ))}
      </ul>
      <Modal open={!!edit} onClose={() => setEdit(null)} size="sm" title={edit === 'new' ? 'Nuova sala' : 'Modifica sala'} footer={<><Button onClick={() => setEdit(null)}>Annulla</Button><Button variant="primary" onClick={submit}>Salva sala</Button></>}>
        <div className="space-y-4">
          <Field label="Nome" required>{(p) => <Input {...p} data-autofocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
          <Field label="Colore">{(p) => <Input {...p} type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} className="h-10 w-20 p-1" />}</Field>
        </div>
      </Modal>
    </Card>
  )
}

function InventorySection() {
  const { draft, set, dirty, busy, save, reset } = useSection('inventory')
  const cats = useDB((s) => s.inventoryCategories)
  const toast = useToast()
  const [name, setName] = useState('')
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Avvisi di magazzino" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Avviso scadenza (giorni prima)">{(p) => <Input {...p} type="number" min={1} value={draft.expiryWarningDays} onChange={(e) => set('expiryWarningDays', Number(e.target.value))} />}</Field>
          <Field label="Scorta minima predefinita">{(p) => <Input {...p} type="number" min={0} value={draft.defaultMinStock} onChange={(e) => set('defaultMinStock', Number(e.target.value))} />}</Field>
        </CardBody>
        <SaveBar dirty={dirty} busy={busy} onReset={reset} onSave={() => save((d) => (d.expiryWarningDays < 1 ? 'Valore non valido.' : null))} />
      </Card>
      <Card>
        <CardHeader title="Categorie di magazzino" />
        <ul className="divide-y divide-line">{cats.map((c) => <li key={c.id} className="px-5 py-2.5 text-[13.5px]">{c.name}</li>)}</ul>
        <div className="flex gap-2 border-t border-line p-4">
          <Input aria-label="Nuova categoria" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nuova categoria" />
          <Button onClick={async () => { try { await saveInventoryCategory(name); setName(''); toast.success('Categoria aggiunta') } catch (e) { toast.fromError(e) } }}>Aggiungi</Button>
        </div>
      </Card>
    </div>
  )
}

function PrivacySection() {
  const sys = useSection('system')
  const pr = useSection('privacy')
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Sicurezza della sessione" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Disconnessione per inattività" hint="Protegge i dati se il computer resta incustodito">{(p) => <Select {...p} value={sys.draft.sessionTimeoutMin} onChange={(e) => sys.set('sessionTimeoutMin', Number(e.target.value))}>{[5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m} minuti</option>)}</Select>}</Field>
          <Field label="Fuso orario">{(p) => <Input {...p} value={sys.draft.timezone} disabled />}</Field>
        </CardBody>
        <SaveBar dirty={sys.dirty} busy={sys.busy} onReset={sys.reset} onSave={() => sys.save()} />
      </Card>
      <Card>
        <CardHeader title="Conservazione dei dati" description="Parametri di riferimento: definire i tempi con il DPO / consulente privacy" />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Field label="Cartelle cliniche (anni)">{(p) => <Input {...p} type="number" min={1} value={pr.draft.clinicalRetentionYears} onChange={(e) => pr.set('clinicalRetentionYears', Number(e.target.value))} />}</Field>
          <Field label="Revisione pazienti inattivi (anni)">{(p) => <Input {...p} type="number" min={1} value={pr.draft.inactivePatientReviewYears} onChange={(e) => pr.set('inactivePatientReviewYears', Number(e.target.value))} />}</Field>
          <Field label="Registro attività (anni)">{(p) => <Input {...p} type="number" min={1} value={pr.draft.auditRetentionYears} onChange={(e) => pr.set('auditRetentionYears', Number(e.target.value))} />}</Field>
        </CardBody>
        <SaveBar dirty={pr.dirty} busy={pr.busy} onReset={pr.reset} onSave={() => pr.save()} />
      </Card>
      <Callout tone="warning" title="Prototipo non conforme per dati reali">Questo frontend con dati salvati nel browser non è un sistema conforme al GDPR. Per l’uso reale servono: backend con autenticazione sicura, cifratura dei dati sanitari, backup, registro dei trattamenti, nomina dei responsabili, DPIA e contratti con i fornitori.</Callout>
    </div>
  )
}

function DataSection() {
  const confirm = useConfirm()
  const toast = useToast()
  const counts = { p: useDB((s) => s.patients.length), a: useDB((s) => s.appointments.length), i: useDB((s) => s.invoices.length) }
  const [busy, setBusy] = useState(false)
  return (
    <Card>
      <CardHeader title="Dati dimostrativi" description="Tutti i dati sono fittizi e salvati solo in questo browser (IndexedDB)" />
      <CardBody className="space-y-4 text-[13.5px]">
        <p className="text-muted">Contenuto attuale: {counts.p} pazienti, {counts.a} appuntamenti, {counts.i} fatture.</p>
        <Callout tone="danger" title="Reimposta dati demo">Cancella tutte le modifiche fatte in questo browser e rigenera i dati fittizi iniziali. L’operazione non è reversibile.</Callout>
        <Button variant="danger" loading={busy} onClick={async () => {
          const r = await confirm({ title: 'Reimpostare tutti i dati demo?', description: 'Pazienti, appuntamenti, fatture e impostazioni torneranno allo stato iniziale.', confirmLabel: 'Reimposta dati', typeToConfirm: 'REIMPOSTA', tone: 'danger' })
          if (!r.ok) return
          setBusy(true)
          try { await resetDemoData(); toast.success('Dati demo reimpostati') } catch (e) { toast.fromError(e) } finally { setBusy(false) }
        }}>Reimposta dati demo</Button>
      </CardBody>
    </Card>
  )
}
