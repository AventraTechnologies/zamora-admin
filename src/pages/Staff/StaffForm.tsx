import { useEffect, useState } from 'react'
import type { Staff, StaffStatus } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { SlideOver } from '@/components/ui/Overlay'
import { Button } from '@/components/ui/Button'
import { Checkbox, Field, FormSection, Input, Select, Switch, Textarea } from '@/components/ui/Form'
import { Callout } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { staffStatus } from '@/lib/labels'
import { saveStaff } from '@/services/operations'
import { toISODate } from '@/utils/date'

const COLORS = ['#123047', '#2A9D8F', '#7C3AED', '#D97706', '#0891B2', '#DB2777', '#16A34A', '#64748B']
const DEFAULT_SCHEDULE = { 1: [{ start: '09:00', end: '13:00' }, { start: '14:00', end: '18:00' }], 2: [{ start: '09:00', end: '13:00' }, { start: '14:00', end: '18:00' }], 3: [{ start: '09:00', end: '13:00' }, { start: '14:00', end: '18:00' }], 4: [{ start: '09:00', end: '13:00' }, { start: '14:00', end: '18:00' }], 5: [{ start: '09:00', end: '13:00' }] }

type F = { title: string; firstName: string; lastName: string; roleId: string; position: string; specialization: string; email: string; phone: string; status: StaffStatus; joinedAt: string; color: string; bookable: boolean; bio: string }

export function StaffForm({ open, onClose, staff, onSaved }: { open: boolean; onClose: () => void; staff?: Staff; onSaved?: (s: Staff) => void }) {
  const roles = useDB((s) => s.roles)
  const can = useCan()
  const toast = useToast()
  const [f, setF] = useState<F | null>(null)
  const [account, setAccount] = useState(false)
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setErr({}); setAccount(false); setPassword('')
    setF(staff
      ? { title: staff.title ?? '', firstName: staff.firstName, lastName: staff.lastName, roleId: staff.roleId, position: staff.position, specialization: staff.specialization ?? '', email: staff.email, phone: staff.phone, status: staff.status, joinedAt: staff.joinedAt, color: staff.color, bookable: staff.bookable, bio: staff.bio ?? '' }
      : { title: '', firstName: '', lastName: '', roleId: 'assistant', position: '', specialization: '', email: '', phone: '', status: 'active', joinedAt: toISODate(new Date()), color: COLORS[Math.floor(Math.random() * COLORS.length)], bookable: false, bio: '' })
  }, [open, staff])

  if (!f) return null
  const set = <K extends keyof F>(k: K, v: F[K]) => { setF({ ...f, [k]: v }); setErr((e) => ({ ...e, [k]: '' })) }

  const submit = async () => {
    const e: Record<string, string> = {}
    if (!f.firstName.trim()) e.firstName = 'Inserisci il nome'
    if (!f.lastName.trim()) e.lastName = 'Inserisci il cognome'
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Inserisci un indirizzo email valido'
    if (!f.position.trim()) e.position = 'Indica la mansione'
    if (account && password.length < 8) e.password = 'Almeno 8 caratteri'
    setErr(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      const saved = await saveStaff(
        { ...f, title: f.title || undefined, specialization: f.specialization || undefined, bio: f.bio || undefined, roleId: f.roleId as Staff['roleId'], schedule: staff?.schedule ?? (f.bookable ? DEFAULT_SCHEDULE : DEFAULT_SCHEDULE), id: staff?.id },
        account ? { create: true, password } : undefined,
      )
      toast.success(staff ? 'Profilo aggiornato' : 'Membro del personale aggiunto', `${f.firstName} ${f.lastName}`)
      onSaved?.(saved)
      onClose()
    } catch (x) { toast.fromError(x) } finally { setBusy(false) }
  }

  return (
    <SlideOver open={open} onClose={onClose} width="lg" title={staff ? `Modifica ${staff.firstName} ${staff.lastName}` : 'Nuovo membro del personale'}
      footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>{staff ? 'Salva modifiche' : 'Aggiungi al personale'}</Button></>}>
      <div className="space-y-7">
        <FormSection title="Anagrafica">
          <div className="grid gap-4 sm:grid-cols-[110px_1fr_1fr]">
            <Field label="Titolo">{(p) => <Select {...p} value={f.title} onChange={(e) => set('title', e.target.value)}><option value="">—</option><option>Dott.</option><option>Dott.ssa</option></Select>}</Field>
            <Field label="Nome" required error={err.firstName}>{(p) => <Input {...p} value={f.firstName} onChange={(e) => set('firstName', e.target.value)} />}</Field>
            <Field label="Cognome" required error={err.lastName}>{(p) => <Input {...p} value={f.lastName} onChange={(e) => set('lastName', e.target.value)} />}</Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" required error={err.email}>{(p) => <Input {...p} type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />}</Field>
            <Field label="Telefono">{(p) => <Input {...p} type="tel" value={f.phone} onChange={(e) => set('phone', e.target.value)} />}</Field>
          </div>
        </FormSection>
        <FormSection title="Ruolo e mansione">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Ruolo (permessi)" required hint={!can('roles.manage') && staff ? 'Il ruolo determina l’accesso al gestionale' : undefined}>
              {(p) => <Select {...p} value={f.roleId} onChange={(e) => set('roleId', e.target.value)} disabled={staff?.roleId === 'super_admin' && !can('roles.manage')}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>}
            </Field>
            <Field label="Mansione" required error={err.position}>{(p) => <Input {...p} value={f.position} onChange={(e) => set('position', e.target.value)} placeholder="es. Assistente alla poltrona" />}</Field>
            <Field label="Specializzazione">{(p) => <Input {...p} value={f.specialization} onChange={(e) => set('specialization', e.target.value)} />}</Field>
            <Field label="Stato">{(p) => <Select {...p} value={f.status} onChange={(e) => set('status', e.target.value as StaffStatus)}>{(Object.keys(staffStatus) as StaffStatus[]).map((s) => <option key={s} value={s}>{staffStatus[s].label}</option>)}</Select>}</Field>
            <Field label="In servizio dal">{(p) => <Input {...p} type="date" value={f.joinedAt} onChange={(e) => set('joinedAt', e.target.value)} />}</Field>
            <fieldset>
              <legend className="mb-1.5 text-[13px] font-medium">Colore in agenda</legend>
              <div className="flex flex-wrap gap-2 pt-1">
                {COLORS.map((c) => <button key={c} type="button" aria-label={`Colore ${c}`} aria-pressed={f.color === c} onClick={() => set('color', c)} className="size-7 rounded-full ring-offset-2 aria-pressed:ring-2 aria-pressed:ring-ink" style={{ background: c }} />)}
              </div>
            </fieldset>
          </div>
          <Switch label="Prenotabile in agenda" description="Odontoiatri e igienisti che ricevono appuntamenti" checked={f.bookable} onChange={(v) => set('bookable', v)} />
          <Field label="Note / biografia">{(p) => <Textarea {...p} rows={2} value={f.bio} onChange={(e) => set('bio', e.target.value)} />}</Field>
        </FormSection>
        {!staff && can('users.manage') && (
          <FormSection title="Accesso al gestionale">
            <Checkbox checked={account} onChange={(e) => setAccount(e.target.checked)} label="Crea un account di accesso" description="L’utente accederà con l’email indicata e il ruolo selezionato." />
            {account && (
              <>
                <Field label="Password iniziale" required error={err.password}>{(p) => <Input {...p} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
                <Callout tone="warning">Solo demo: la password è salvata nel browser. In produzione l’autenticazione è gestita dal server con password cifrate e invito via email.</Callout>
              </>
            )}
          </FormSection>
        )}
      </div>
    </SlideOver>
  )
}
