import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Ban, CalendarClock, CheckCircle2, ClipboardCheck, DoorOpen, FilePlus2, Mail, MessageCircle, MessageSquarePlus, Pencil, PlayCircle, RotateCcw, Stethoscope, UserCheck, UserX,
} from 'lucide-react'
import type { Appointment, AppointmentStatus, CommunicationChannel, CommunicationKind } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { SlideOver } from '@/components/ui/Overlay'
import { Button } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Callout } from '@/components/ui/Feedback'
import { Menu } from '@/components/ui/Menu'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { appointmentStatus, appointmentType, communicationChannel, communicationKind, communicationStatus } from '@/lib/labels'
import { allowedTransitions, markCommunication, prepareCommunication, setAppointmentStatus } from '@/services/clinic'
import { fullName } from '@/services/derived'
import { formatDateLong, formatDateTime, formatTime } from '@/utils/format'
import { cn } from '@/utils/cn'
import { toISODate } from '@/utils/date'

const ACTION: Partial<Record<AppointmentStatus, { label: string; icon: React.ReactNode; variant?: 'primary' | 'teal' | 'secondary' }>> = {
  confirmed: { label: 'Segna confermato', icon: <CheckCircle2 className="size-4" /> },
  checked_in: { label: 'Paziente arrivato', icon: <UserCheck className="size-4" />, variant: 'teal' },
  in_progress: { label: 'Inizia visita', icon: <PlayCircle className="size-4" />, variant: 'teal' },
  completed: { label: 'Completa appuntamento', icon: <ClipboardCheck className="size-4" />, variant: 'primary' },
  scheduled: { label: 'Ripristina', icon: <RotateCcw className="size-4" /> },
}

function waLink(phone: string, text: string) {
  return `https://wa.me/${phone.replace(/\D/g, '').replace(/^00/, '')}?text=${encodeURIComponent(text)}`
}

export function AppointmentDetail({ appointmentId, onClose, onEdit }: { appointmentId: string | null; onClose: () => void; onEdit: (a: Appointment) => void }) {
  const a = useDB((s) => s.appointments.find((x) => x.id === appointmentId))
  const patient = useDB((s) => s.patients.find((p) => p.id === a?.patientId))
  const dentist = useDB((s) => s.staff.find((p) => p.id === a?.dentistId))
  const treatment = useDB((s) => s.treatments.find((t) => t.id === a?.treatmentId))
  const room = useDB((s) => s.rooms.find((r) => r.id === a?.roomId))
  const staff = useDB((s) => s.staff)
  const invoice = useDB((s) => s.invoices.find((i) => i.appointmentId === a?.id && i.status !== 'cancelled'))
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const [busy, setBusy] = useState<string | null>(null)

  const open = !!appointmentId && !!a
  if (!a) return <SlideOver open={false} onClose={onClose} title="">{null}</SlideOver>

  const change = async (s: AppointmentStatus) => {
    let reason: string | undefined
    if (s === 'cancelled') {
      const r = await confirm({ title: 'Annullare l’appuntamento?', description: `${fullName(patient)} — ${formatDateLong(a.start)} alle ${formatTime(a.start)}. Lo slot tornerà disponibile.`, confirmLabel: 'Annulla appuntamento', reasonLabel: 'Motivo dell’annullamento' })
      if (!r.ok) return
      reason = r.reason
    }
    if (s === 'no_show') {
      const r = await confirm({ title: 'Segnare come “non presentato”?', description: 'Lo stato non potrà essere modificato in seguito.', confirmLabel: 'Conferma' })
      if (!r.ok) return
    }
    setBusy(s)
    try {
      await setAppointmentStatus(a.id, s, reason)
      toast.success(appointmentStatus[s].label, fullName(patient))
    } catch (e) { toast.fromError(e) } finally { setBusy(null) }
  }

  const isFuture = toISODate(new Date(a.start)) > toISODate(new Date())
  const transitions = allowedTransitions(a.status).filter((t) => !(isFuture && ['checked_in', 'in_progress', 'completed', 'no_show'].includes(t)))
  const primary = transitions.filter((t) => ACTION[t] && t !== 'scheduled')
  const editable = ['scheduled', 'confirmed', 'checked_in', 'in_progress'].includes(a.status)
  const consent = patient?.consents.find((c) => c.type === 'comunicazioni')?.granted

  const openComm = async (commId: string, channel: CommunicationChannel, body: string) => {
    if (!patient) return
    if (channel === 'email' && !patient.email) return toast.error('Email non disponibile', 'Il paziente non ha un indirizzo email in anagrafica.')
    const url = channel === 'email' ? `mailto:${patient.email}?subject=${encodeURIComponent('Studio Dentistico Zamora — appuntamento')}&body=${encodeURIComponent(body)}` : waLink(patient.phone, body)
    window.open(url, '_blank', 'noopener')
    await markCommunication(a.id, commId, 'opened_manually', channel)
    toast.info('Messaggio aperto', `Controlla e invia il messaggio da ${communicationChannel[channel]}. L’invio non è verificato dal sistema.`)
  }
  const prepare = async (kind: CommunicationKind) => {
    try { await prepareCommunication(a.id, kind, 'whatsapp'); toast.success('Messaggio preparato', communicationKind[kind]) } catch (e) { toast.fromError(e) }
  }

  const timeline = [
    { at: a.createdAt, label: 'Creato', by: a.createdBy },
    a.rescheduledFrom && { at: a.rescheduledFrom, label: `Spostato (orario originale ${formatDateTime(a.rescheduledFrom)})` },
    a.checkedInAt && { at: a.checkedInAt, label: 'Paziente arrivato' },
    a.startedAt && { at: a.startedAt, label: 'Visita iniziata' },
    a.completedAt && { at: a.completedAt, label: 'Completato' },
    a.cancelledAt && { at: a.cancelledAt, label: `Annullato — ${a.cancelReason}` },
  ].filter(Boolean) as { at: string; label: string; by?: string }[]

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      width="md"
      title={`Appuntamento ${a.code}`}
      header={
        <div>
          <div className="flex items-center gap-2"><span className="font-mono text-xs text-muted">{a.code}</span><StatusBadge def={appointmentStatus[a.status]} /></div>
          <h2 className="mt-1 text-base font-semibold capitalize">{formatDateLong(a.start)}</h2>
          <p className="text-[13px] text-muted tabular">{formatTime(a.start)} – {formatTime(a.end)} · {appointmentType[a.type]}</p>
        </div>
      }
      footer={
        can('appointments.manage') && (transitions.length > 0 || editable) ? (
          <div className="flex w-full flex-wrap items-center gap-2">
            {transitions.some((t) => t === 'cancelled' || t === 'no_show') && (
              <Menu
                align="start"
                trigger={(t) => <Button {...t} variant="ghost">Altro</Button>}
                items={[
                  ...(transitions.includes('no_show') ? [{ label: 'Non presentato', icon: <UserX />, onSelect: () => change('no_show') }] : []),
                  ...(transitions.includes('cancelled') ? [{ label: 'Annulla appuntamento', icon: <Ban />, danger: true, onSelect: () => change('cancelled') }] : []),
                ]}
              />
            )}
            <div className="ml-auto flex flex-wrap gap-2">
              {editable && <Button icon={<Pencil className="size-4" />} onClick={() => onEdit(a)}>{a.status === 'in_progress' ? 'Modifica' : 'Modifica / sposta'}</Button>}
              {transitions.includes('scheduled') && a.status === 'cancelled' && <Button loading={busy === 'scheduled'} icon={ACTION.scheduled!.icon} onClick={() => change('scheduled')}>Ripristina</Button>}
              {primary.slice(-2).map((t) => (
                <Button key={t} variant={ACTION[t]!.variant ?? 'secondary'} loading={busy === t} icon={ACTION[t]!.icon} onClick={() => change(t)}>{ACTION[t]!.label}</Button>
              ))}
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-6">
        <Link to={`/patients/${patient?.id}`} className="flex items-center gap-3 rounded-xl border border-line p-3 hover:bg-canvas">
          {patient && <Avatar first={patient.firstName} last={patient.lastName} size="lg" />}
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{fullName(patient)}</p>
            <p className="text-xs text-muted">{patient?.code} · {patient?.phone}</p>
          </div>
          <span className="text-xs font-medium text-teal-700">Scheda →</span>
        </Link>
        {can('clinical.view') && patient?.alerts.length ? <Callout tone="danger" title="Avvisi clinici">{patient.alerts.join(' · ')}</Callout> : null}

        <dl className="grid grid-cols-2 gap-4 text-[13px]">
          <div><dt className="flex items-center gap-1.5 text-xs text-muted"><Stethoscope className="size-3.5" />Medico</dt><dd className="mt-0.5 flex items-center gap-1.5 font-medium"><span className="size-2 rounded-full" style={{ background: dentist?.color }} />{fullName(dentist, true)}</dd></div>
          <div><dt className="flex items-center gap-1.5 text-xs text-muted"><DoorOpen className="size-3.5" />Sala</dt><dd className="mt-0.5 font-medium">{room?.name}</dd></div>
          <div className="col-span-2"><dt className="text-xs text-muted">Trattamento</dt><dd className="mt-0.5 font-medium">{treatment?.name ?? '—'}</dd></div>
          {a.notes && <div className="col-span-2"><dt className="text-xs text-muted">Note</dt><dd className="mt-0.5">{a.notes}</dd></div>}
        </dl>

        {a.status === 'completed' && (
          <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-4">
            <p className="text-[13px] font-semibold">Dopo la visita</p>
            <p className="mt-0.5 text-xs text-muted">Il completamento dell’appuntamento non registra automaticamente le prestazioni: registra la procedura dal piano di cura.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {can('clinical.view') && <Link to={`/patients/${a.patientId}?tab=plans`}><Button size="sm" icon={<ClipboardCheck className="size-3.5" />}>Piano di cura</Button></Link>}
              {invoice ? (
                <Link to={`/billing/${invoice.id}`}><Button size="sm" icon={<FilePlus2 className="size-3.5" />}>Vedi fattura {invoice.number}</Button></Link>
              ) : can('billing.manage') && (
                <Link to={`/billing?new=1&patient=${a.patientId}&appointment=${a.id}`}><Button size="sm" variant="primary" icon={<FilePlus2 className="size-3.5" />}>Crea fattura</Button></Link>
              )}
            </div>
          </div>
        )}

        {/* Comunicazioni */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold tracking-wide text-subtle uppercase">Comunicazioni al paziente</p>
            {can('appointments.manage') && consent && (
              <Menu
                trigger={(t) => <Button {...t} size="sm" variant="ghost" icon={<MessageSquarePlus className="size-3.5" />}>Prepara</Button>}
                items={(Object.keys(communicationKind) as CommunicationKind[]).map((k) => ({ label: communicationKind[k], onSelect: () => prepare(k) }))}
              />
            )}
          </div>
          <Callout className="mb-3">Nessun servizio SMS/WhatsApp/email è collegato: i messaggi vengono preparati e aperti nell’app dell’operatore, che li invia manualmente. Il sistema non ne conferma la consegna.</Callout>
          {!consent && <p className="text-[13px] text-muted">Il paziente non ha dato il consenso alle comunicazioni: nessun promemoria preparato.</p>}
          <ul className="space-y-2">
            {a.communications.map((c) => (
              <li key={c.id} className="rounded-lg border border-line p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium">{communicationKind[c.kind]}</span>
                  <Badge>{communicationChannel[c.channel]}</Badge>
                  <StatusBadge def={communicationStatus[c.status]} />
                  {c.handledAt && <span className="text-[11px] text-subtle">{formatDateTime(c.handledAt)} · {fullName(staff.find((s) => s.id === c.handledBy))}</span>}
                </div>
                {c.body && <p className="mt-2 rounded-md bg-canvas px-3 py-2 text-xs leading-relaxed text-muted">{c.body}</p>}
                {c.status === 'pending' && can('appointments.manage') && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" icon={<MessageCircle className="size-3.5" />} onClick={() => openComm(c.id, 'whatsapp', c.body)}>Apri in WhatsApp</Button>
                    <Button size="sm" icon={<Mail className="size-3.5" />} onClick={() => openComm(c.id, 'email', c.body)}>Apri email</Button>
                    <Button size="sm" variant="ghost" onClick={() => markCommunication(a.id, c.id, 'skipped')}>Non inviare</Button>
                  </div>
                )}
              </li>
            ))}
            {a.communications.length === 0 && consent && <p className="text-[13px] text-muted">Nessuna comunicazione preparata.</p>}
          </ul>
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold tracking-wide text-subtle uppercase">Cronologia</p>
          <ol className="relative space-y-3 border-l border-line pl-4">
            {timeline.sort((x, y) => x.at.localeCompare(y.at)).map((t, i) => (
              <li key={i} className="relative text-[13px]">
                <span className={cn('absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-2 ring-white', i === timeline.length - 1 ? 'bg-teal' : 'bg-line-strong')} />
                <p>{t.label}</p>
                <p className="text-xs text-subtle">{formatDateTime(t.at)}{t.by ? ` · ${fullName(staff.find((s) => s.id === t.by))}` : ''}</p>
              </li>
            ))}
          </ol>
        </div>
        <p className="flex items-center gap-1.5 text-[11px] text-subtle"><CalendarClock className="size-3.5" />Creato il {formatDateTime(a.createdAt)}</p>
      </div>
    </SlideOver>
  )
}
