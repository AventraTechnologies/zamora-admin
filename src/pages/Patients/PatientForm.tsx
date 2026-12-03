import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Patient } from '@/types'
import { SlideOver } from '@/components/ui/Overlay'
import { Button } from '@/components/ui/Button'
import { Checkbox, Field, FormSection, Input, Select, TagInput, Textarea } from '@/components/ui/Form'
import { Callout } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { useCan } from '@/hooks/useAuth'
import { useDentists } from '@/hooks/data'
import { createPatient, updatePatient } from '@/services/clinic'
import { fullName } from '@/services/derived'
import { toISODate } from '@/utils/date'

const phoneRe = /^\+?[\d\s().-]{6,20}$/

const schema = z.object({
  firstName: z.string().trim().min(1, 'Inserisci il nome').max(60),
  lastName: z.string().trim().min(1, 'Inserisci il cognome').max(60),
  dob: z.string().min(1, 'Inserisci la data di nascita').refine((v) => v <= toISODate(new Date()), 'La data non può essere futura').refine((v) => v >= '1900-01-01', 'Data non valida'),
  gender: z.enum(['F', 'M', 'X'], { message: 'Seleziona un’opzione' }),
  phone: z.string().trim().min(1, 'Inserisci un numero di telefono').regex(phoneRe, 'Numero non valido (es. +39 333 123 4567)'),
  email: z.string().trim().refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), 'Email non valida'),
  address: z.string().trim().max(120),
  city: z.string().trim().max(60),
  postalCode: z.string().trim().refine((v) => !v || /^\d{5}$/.test(v), 'Il CAP ha 5 cifre'),
  country: z.string().trim().min(1, 'Indica il paese'),
  emergencyName: z.string().trim().max(80),
  emergencyPhone: z.string().trim().refine((v) => !v || phoneRe.test(v), 'Numero non valido'),
  emergencyRelation: z.string().trim().max(40),
  assignedDentistId: z.string(),
  medicalHistory: z.string().max(2000),
  allergies: z.array(z.string()),
  conditions: z.array(z.string()),
  medications: z.array(z.string()),
  surgeries: z.string().max(1000),
  alerts: z.array(z.string()),
  notes: z.string().max(2000),
  consentPrivacy: z.boolean(),
  consentHealth: z.boolean(),
  consentComms: z.boolean(),
})
type Values = z.infer<typeof schema>

const empty: Values = {
  firstName: '', lastName: '', dob: '', gender: 'F', phone: '', email: '', address: '', city: 'Milano', postalCode: '', country: 'Italia',
  emergencyName: '', emergencyPhone: '', emergencyRelation: '', assignedDentistId: '', medicalHistory: '', allergies: [], conditions: [], medications: [],
  surgeries: '', alerts: [], notes: '', consentPrivacy: false, consentHealth: false, consentComms: false,
}

function toValues(p: Patient): Values {
  return {
    firstName: p.firstName, lastName: p.lastName, dob: p.dob, gender: p.gender, phone: p.phone, email: p.email, address: p.address, city: p.city,
    postalCode: p.postalCode, country: p.country, emergencyName: p.emergencyContact.name, emergencyPhone: p.emergencyContact.phone,
    emergencyRelation: p.emergencyContact.relation, assignedDentistId: p.assignedDentistId ?? '', medicalHistory: p.medicalHistory, allergies: p.allergies,
    conditions: p.conditions, medications: p.medications, surgeries: p.surgeries, alerts: p.alerts, notes: p.notes,
    consentPrivacy: true, consentHealth: true, consentComms: !!p.consents.find((c) => c.type === 'comunicazioni')?.granted,
  }
}

export function PatientForm({ open, onClose, patient, onSaved }: { open: boolean; onClose: () => void; patient?: Patient; onSaved?: (p: Patient) => void }) {
  const can = useCan()
  const toast = useToast()
  const dentists = useDentists()
  const editing = !!patient
  // In modifica, i dati sanitari sono visibili solo a chi ha accesso clinico
  const showMedical = !editing || can('clinical.view')
  const { register, handleSubmit, control, reset, setError, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty, mode: 'onBlur', reValidateMode: 'onChange' })

  useEffect(() => {
    if (open) reset(patient ? toValues(patient) : empty)
  }, [open, patient, reset])

  const onSubmit = async (v: Values) => {
    if (!editing && (!v.consentPrivacy || !v.consentHealth)) {
      setError('consentHealth', { message: 'Informativa privacy e consenso al trattamento dei dati sanitari sono necessari per registrare il paziente.' })
      return
    }
    const today = toISODate(new Date())
    const base = {
      firstName: v.firstName, lastName: v.lastName, dob: v.dob, gender: v.gender, phone: v.phone, email: v.email, address: v.address, city: v.city,
      postalCode: v.postalCode, country: v.country, notes: v.notes, assignedDentistId: v.assignedDentistId || undefined,
      emergencyContact: { name: v.emergencyName, phone: v.emergencyPhone, relation: v.emergencyRelation },
    }
    const medical = { medicalHistory: v.medicalHistory, allergies: v.allergies, conditions: v.conditions, medications: v.medications, surgeries: v.surgeries, alerts: v.alerts }
    try {
      if (editing) {
        const p = await updatePatient(patient!.id, showMedical ? { ...base, ...medical } : base)
        toast.success('Anagrafica aggiornata', fullName(p))
        onSaved?.(p)
      } else {
        const p = await createPatient({
          ...base, ...medical,
          consents: [
            { type: 'privacy', granted: true, date: today, recordedBy: '' },
            { type: 'trattamento_dati_sanitari', granted: true, date: today, recordedBy: '' },
            { type: 'comunicazioni', granted: v.consentComms, date: today, recordedBy: '' },
          ],
        })
        toast.success('Paziente registrato', `${fullName(p)} · ${p.code}`)
        onSaved?.(p)
      }
      onClose()
    } catch (e) {
      toast.fromError(e, 'Salvataggio non riuscito')
    }
  }

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      width="lg"
      title={editing ? `Modifica ${fullName(patient)}` : 'Registra nuovo paziente'}
      description={editing ? patient!.code : 'I campi con * sono obbligatori.'}
      footer={
        <>
          <Button onClick={onClose}>Annulla</Button>
          <Button variant="primary" loading={isSubmitting} onClick={handleSubmit(onSubmit)}>{editing ? 'Salva modifiche' : 'Registra paziente'}</Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
        <FormSection title="Dati anagrafici">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome" required error={errors.firstName?.message}>{(p) => <Input {...p} {...register('firstName')} autoComplete="off" data-autofocus />}</Field>
            <Field label="Cognome" required error={errors.lastName?.message}>{(p) => <Input {...p} {...register('lastName')} autoComplete="off" />}</Field>
            <Field label="Data di nascita" required error={errors.dob?.message}>{(p) => <Input {...p} type="date" max={toISODate(new Date())} {...register('dob')} />}</Field>
            <Field label="Sesso" required error={errors.gender?.message}>
              {(p) => (
                <Select {...p} {...register('gender')}>
                  <option value="F">Femmina</option>
                  <option value="M">Maschio</option>
                  <option value="X">Altro / non specificato</option>
                </Select>
              )}
            </Field>
            <Field label="Medico di riferimento" className="sm:col-span-2">
              {(p) => (
                <Select {...p} {...register('assignedDentistId')}>
                  <option value="">Nessuno</option>
                  {dentists.map((d) => <option key={d.id} value={d.id}>{fullName(d, true)} — {d.position}</option>)}
                </Select>
              )}
            </Field>
          </div>
        </FormSection>

        <FormSection title="Contatti">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Telefono" required error={errors.phone?.message}>{(p) => <Input {...p} type="tel" placeholder="+39 333 123 4567" {...register('phone')} />}</Field>
            <Field label="Email" error={errors.email?.message}>{(p) => <Input {...p} type="email" placeholder="nome@esempio.it" {...register('email')} />}</Field>
            <Field label="Indirizzo" className="sm:col-span-2" error={errors.address?.message}>{(p) => <Input {...p} placeholder="Via e numero civico" {...register('address')} />}</Field>
            <Field label="Città" error={errors.city?.message}>{(p) => <Input {...p} {...register('city')} />}</Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="CAP" error={errors.postalCode?.message}>{(p) => <Input {...p} inputMode="numeric" maxLength={5} {...register('postalCode')} />}</Field>
              <Field label="Paese" required error={errors.country?.message}>{(p) => <Input {...p} {...register('country')} />}</Field>
            </div>
          </div>
        </FormSection>

        <FormSection title="Contatto di emergenza">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Nome e cognome">{(p) => <Input {...p} {...register('emergencyName')} />}</Field>
            <Field label="Telefono" error={errors.emergencyPhone?.message}>{(p) => <Input {...p} type="tel" {...register('emergencyPhone')} />}</Field>
            <Field label="Relazione">{(p) => <Input {...p} placeholder="es. Coniuge" {...register('emergencyRelation')} />}</Field>
          </div>
        </FormSection>

        {showMedical ? (
          <FormSection title="Anamnesi" description="Dati sanitari: visibili solo al personale clinico autorizzato.">
            <div className="grid gap-4">
              <Field label="Allergie" hint="Premi Invio per aggiungere">
                {(p) => <Controller control={control} name="allergies" render={({ field }) => <TagInput id={p.id} value={field.value} onChange={field.onChange} placeholder="es. Penicillina" suggestions={['Penicillina', 'Lattice', 'FANS', 'Nichel', 'Anestetici locali']} />} />}
              </Field>
              <Field label="Patologie in atto">
                {(p) => <Controller control={control} name="conditions" render={({ field }) => <TagInput id={p.id} value={field.value} onChange={field.onChange} placeholder="es. Ipertensione arteriosa" suggestions={['Ipertensione arteriosa', 'Diabete', 'Cardiopatia', 'Osteoporosi', 'Gravidanza']} />} />}
              </Field>
              <Field label="Farmaci assunti">
                {(p) => <Controller control={control} name="medications" render={({ field }) => <TagInput id={p.id} value={field.value} onChange={field.onChange} placeholder="Nome e dosaggio" />} />}
              </Field>
              <Field label="Avvisi clinici" hint="Mostrati in evidenza nella scheda del paziente">
                {(p) => <Controller control={control} name="alerts" render={({ field }) => <TagInput id={p.id} value={field.value} onChange={field.onChange} placeholder="es. Terapia anticoagulante" />} />}
              </Field>
              <Field label="Anamnesi generale">{(p) => <Textarea {...p} rows={3} {...register('medicalHistory')} />}</Field>
              <Field label="Interventi chirurgici precedenti">{(p) => <Textarea {...p} rows={2} {...register('surgeries')} />}</Field>
            </div>
          </FormSection>
        ) : (
          <Callout>I dati sanitari non sono modificabili con il tuo ruolo.</Callout>
        )}

        <FormSection title="Note">
          <Field label="Note amministrative">{(p) => <Textarea {...p} rows={2} placeholder="Preferenze di contatto, fatturazione…" {...register('notes')} />}</Field>
        </FormSection>

        {!editing && (
          <FormSection title="Consensi" description="Raccogli la firma sul modulo cartaceo o digitale prima di registrare.">
            <div className="space-y-3 rounded-lg border border-line bg-canvas/60 p-4">
              <Checkbox label="Informativa privacy consegnata e firmata (art. 13 GDPR)" {...register('consentPrivacy')} />
              <Checkbox label="Consenso al trattamento dei dati sanitari" {...register('consentHealth')} />
              <Checkbox label="Consenso a promemoria e comunicazioni (email/WhatsApp)" description="Facoltativo" {...register('consentComms')} />
              {errors.consentHealth?.message && <p className="text-xs text-danger" role="alert">{errors.consentHealth.message}</p>}
            </div>
          </FormSection>
        )}
        <button type="submit" hidden />
      </form>
    </SlideOver>
  )
}
