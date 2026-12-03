import { useEffect, useMemo, useState } from 'react'
import { CalendarX2, Clock } from 'lucide-react'
import type { Appointment, AppointmentStatus, AppointmentType } from '@/types'
import { useDB } from '@/store/db'
import { useDentists, useVisiblePatients } from '@/hooks/data'
import { SlideOver } from '@/components/ui/Overlay'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Form'
import { Combobox } from '@/components/ui/Combobox'
import { Callout } from '@/components/ui/Feedback'
import { Avatar } from '@/components/ui/Avatar'
import { useToast } from '@/components/ui/Toast'
import { appointmentStatus, appointmentType } from '@/lib/labels'
import { availableSlots, dentistAvailability, findConflicts, fullName } from '@/services/derived'
import { createAppointment, updateAppointment } from '@/services/clinic'
import { combine, minutesToTime, timeOf, timeToMinutes, toISODate } from '@/utils/date'
import { formatDate, formatTime } from '@/utils/format'
import { cn } from '@/utils/cn'

export type AppointmentDefaults = { patientId?: string; dentistId?: string; roomId?: string; date?: string; startTime?: string }

type FormState = {
  patientId: string; dentistId: string; treatmentId: string; roomId: string; date: string; startTime: string; duration: number
  type: AppointmentType; status: AppointmentStatus; notes: string
}

export function AppointmentForm({ open, onClose, appointment, defaults, onSaved }: { open: boolean; onClose: () => void; appointment?: Appointment; defaults?: AppointmentDefaults; onSaved?: (a: Appointment) => void }) {
  const toast = useToast()
  const patients = useVisiblePatients()
  const dentists = useDentists()
  const treatments = useDB((s) => s.treatments)
  const categories = useDB((s) => s.treatmentCategories)
  const rooms = useDB((s) => s.rooms).filter((r) => r.active)
  const appointments = useDB((s) => s.appointments)
  const leaves = useDB((s) => s.leaves)
  const holidays = useDB((s) => s.holidays)
  const cfg = useDB((s) => s.settings.appointments)
  const [f, setF] = useState<FormState | null>(null)
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    if (appointment) {
      setF({
        patientId: appointment.patientId, dentistId: appointment.dentistId, treatmentId: appointment.treatmentId ?? '', roomId: appointment.roomId,
        date: toISODate(new Date(appointment.start)), startTime: timeOf(appointment.start),
        duration: Math.round((new Date(appointment.end).getTime() - new Date(appointment.start).getTime()) / 60000),
        type: appointment.type, status: appointment.status, notes: appointment.notes,
      })
    } else {
      const dentistId = defaults?.dentistId ?? dentists[0]?.id ?? ''
      const usualRoom = appointments.filter((a) => a.dentistId === dentistId).slice(-1)[0]?.roomId
      setF({
        patientId: defaults?.patientId ?? '', dentistId, treatmentId: '', roomId: defaults?.roomId ?? usualRoom ?? rooms[0]?.id ?? '',
        date: defaults?.date ?? toISODate(new Date()), startTime: defaults?.startTime ?? '', duration: cfg.defaultDuration,
        type: 'controllo', status: 'scheduled', notes: '',
      })
    }
    setErrors({})
  }, [open, appointment]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => { setF((s) => (s ? { ...s, [k]: v } : s)); setErrors((e) => ({ ...e, [k]: undefined })) }

  const dentist = dentists.find((d) => d.id === f?.dentistId)
  const endTime = f?.startTime ? minutesToTime(Math.min(timeToMinutes(f.startTime) + f.duration, 23 * 60 + 59)) : ''

  const slots = useMemo(() => {
    if (!f || !dentist || !f.date) return []
    const list = availableSlots({ staff: dentist, dateISO: f.date, duration: f.duration, step: cfg.slotMinutes, appointments, leaves, holidays, roomId: f.roomId, excludeId: appointment?.id, patientId: f.patientId || undefined })
    if (f.date !== toISODate(new Date())) return list
    const cut = timeOf(new Date().toISOString())
    return list.filter((s) => s > cut)
  }, [f, dentist, appointments, leaves, holidays, cfg.slotMinutes, appointment?.id])

  const availability = f && dentist && f.date ? dentistAvailability(dentist, f.date, leaves, holidays) : null
  const conflicts = useMemo(() => {
    if (!f || !f.startTime || !f.dentistId || !f.roomId) return []
    return findConflicts(appointments, { id: appointment?.id, start: combine(f.date, f.startTime), end: combine(f.date, endTime), dentistId: f.dentistId, roomId: f.roomId, patientId: f.patientId })
  }, [f, endTime, appointments, appointment?.id])
  const outsideShift = !!(f?.startTime && availability?.working && !availability.shifts.some((s) => f.startTime >= s.start && endTime <= s.end))

  if (!f) return null

  const patientOptions = patients.filter((p) => p.status !== 'archived').map((p) => ({ value: p.id, label: `${p.lastName} ${p.firstName}`, description: `${p.code} · ${p.phone}`, leading: <Avatar first={p.firstName} last={p.lastName} size="xs" /> }))
  const treatmentOptions = treatments.filter((t) => t.active).map((t) => ({ value: t.id, label: t.name, description: `${categories.find((c) => c.id === t.categoryId)?.name} · ${t.duration} min` }))

  const submit = async () => {
    const e: typeof errors = {}
    if (!f.patientId) e.patientId = 'Seleziona il paziente'
    if (!f.dentistId) e.dentistId = 'Seleziona il medico'
    if (!f.roomId) e.roomId = 'Seleziona la sala'
    if (!f.date) e.date = 'Indica la data'
    if (!f.startTime) e.startTime = 'Indica l’orario o scegli uno slot libero'
    if (f.duration < 5 || f.duration > 480) e.duration = 'Durata tra 5 e 480 minuti'
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try {
      const input = { patientId: f.patientId, dentistId: f.dentistId, treatmentId: f.treatmentId || undefined, roomId: f.roomId, date: f.date, startTime: f.startTime, endTime, type: f.type, status: f.status, notes: f.notes }
      const saved = appointment ? await updateAppointment(appointment.id, input) : await createAppointment(input)
      toast.success(appointment ? 'Appuntamento aggiornato' : 'Appuntamento creato', `${formatDate(saved.start)} alle ${formatTime(saved.start)}`)
      onSaved?.(saved)
      onClose()
    } catch (err) {
      toast.fromError(err, 'Impossibile salvare l’appuntamento')
    } finally {
      setBusy(false)
    }
  }

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      width="lg"
      title={appointment ? `Modifica appuntamento ${appointment.code}` : 'Nuovo appuntamento'}
      description="Il sistema impedisce sovrapposizioni per medico, sala e paziente."
      footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} disabled={conflicts.length > 0} onClick={submit}>{appointment ? 'Salva modifiche' : 'Crea appuntamento'}</Button></>}
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paziente" required error={errors.patientId} className="sm:col-span-2">
            {(p) => <Combobox id={p.id} invalid={!!errors.patientId} options={patientOptions} value={f.patientId} onChange={(v) => set('patientId', v)} placeholder="Cerca per nome, ID o telefono…" />}
          </Field>
          <Field label="Trattamento" className="sm:col-span-2" hint="Imposta automaticamente la durata">
            {(p) => (
              <Combobox id={p.id} options={treatmentOptions} value={f.treatmentId} placeholder="Seleziona dal listino (facoltativo)"
                onChange={(v) => {
                  const t = treatments.find((x) => x.id === v)
                  const cat = t?.categoryId
                  setF((s) => s && ({ ...s, treatmentId: v, duration: t ? Math.max(15, Math.ceil(t.duration / 15) * 15) : s.duration, type: cat === 'cat_hygiene' ? 'igiene' : cat === 'cat_general' ? (v === 'tr_first' ? 'prima_visita' : 'controllo') : 'trattamento' }))
                }} />
            )}
          </Field>
          <Field label="Medico" required error={errors.dentistId}>
            {(p) => <Select {...p} value={f.dentistId} onChange={(e) => set('dentistId', e.target.value)}>{dentists.map((d) => <option key={d.id} value={d.id}>{fullName(d, true)} — {d.specialization ?? d.position}</option>)}</Select>}
          </Field>
          <Field label="Sala" required error={errors.roomId}>
            {(p) => <Select {...p} value={f.roomId} onChange={(e) => set('roomId', e.target.value)}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>}
          </Field>
          <Field label="Tipo di appuntamento">
            {(p) => <Select {...p} value={f.type} onChange={(e) => set('type', e.target.value as AppointmentType)}>{(Object.keys(appointmentType) as AppointmentType[]).map((k) => <option key={k} value={k}>{appointmentType[k]}</option>)}</Select>}
          </Field>
          <Field label="Stato">
            {(p) => (
              <Select {...p} value={f.status} onChange={(e) => set('status', e.target.value as AppointmentStatus)} disabled={!!appointment && !['scheduled', 'confirmed'].includes(appointment.status)}>
                <option value="scheduled">Programmato</option>
                <option value="confirmed">Confermato dal paziente</option>
                {appointment && !['scheduled', 'confirmed'].includes(appointment.status) && <option value={appointment.status}>{appointmentStatus[appointment.status].label}</option>}
              </Select>
            )}
          </Field>
        </div>

        <div className="rounded-xl border border-line bg-canvas/50 p-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Data" required error={errors.date} className="sm:col-span-2">{(p) => <Input {...p} type="date" value={f.date} onChange={(e) => set('date', e.target.value)} />}</Field>
            <Field label="Inizio" required error={errors.startTime}>{(p) => <Input {...p} type="time" step={300} value={f.startTime} onChange={(e) => set('startTime', e.target.value)} />}</Field>
            <Field label="Durata (min)" error={errors.duration}>{(p) => <Input {...p} type="number" min={5} max={480} step={5} value={f.duration} onChange={(e) => set('duration', Number(e.target.value))} />}</Field>
          </div>
          <p className="mt-2 text-xs text-muted">Fine prevista: <span className="font-medium text-ink tabular">{endTime || '—'}</span></p>

          <div className="mt-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink"><Clock className="size-3.5" />Orari liberi di {dentist ? fullName(dentist, true) : '—'} il {formatDate(f.date)}</p>
            {availability && !availability.working ? (
              <p className="flex items-center gap-1.5 text-[13px] text-muted"><CalendarX2 className="size-4" />Non disponibile: {availability.reason}.</p>
            ) : slots.length === 0 ? (
              <p className="text-[13px] text-muted">Nessuno slot libero per questa durata. Prova un altro giorno o medico.</p>
            ) : (
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                {slots.map((s) => (
                  <button key={s} type="button" onClick={() => set('startTime', s)} className={cn('rounded-md border px-2 py-1 text-xs font-medium tabular transition-colors', f.startTime === s ? 'border-teal bg-teal text-white' : 'border-line bg-white hover:border-teal hover:text-teal-700')}>
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {conflicts.length > 0 && (
          <Callout tone="danger" title="Orario non disponibile">
            {conflicts.slice(0, 3).map((c) => (
              <p key={c.appointment.id}>
                {c.kind === 'dentist' ? 'Il medico ha già' : c.kind === 'room' ? 'La sala è occupata da' : 'Il paziente ha già'} un appuntamento dalle {formatTime(c.appointment.start)} alle {formatTime(c.appointment.end)}.
              </p>
            ))}
          </Callout>
        )}
        {outsideShift && conflicts.length === 0 && <Callout tone="warning">L’orario è fuori dal turno del medico ({availability?.shifts.map((s) => `${s.start}–${s.end}`).join(', ')}). Puoi salvare comunque.</Callout>}

        <Field label="Note">{(p) => <Textarea {...p} rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Informazioni per lo staff" />}</Field>
      </div>
    </SlideOver>
  )
}
