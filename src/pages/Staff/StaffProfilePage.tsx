import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { CalendarClock, CalendarOff, Clock, Mail, Pencil, Phone, Plus, Trash2, UserRound } from 'lucide-react'
import type { WeekSchedule } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { usePatientMap, useTreatmentMap } from '@/hooks/data'
import { Card, CardBody, CardHeader, KeyValue } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Tabs } from '@/components/ui/Tabs'
import { EmptyState } from '@/components/ui/Feedback'
import { Input } from '@/components/ui/Form'
import { useToast } from '@/components/ui/Toast'
import { appointmentStatus, leaveStatus, leaveType, staffStatus } from '@/lib/labels'
import { fullName } from '@/services/derived'
import { saveSchedule } from '@/services/operations'
import { WEEKDAYS_LONG } from '@/utils/date'
import { formatDate, formatDateTime, formatEUR, formatTime, relativeTime } from '@/utils/format'
import { StaffForm } from './StaffForm'

type Tab = 'overview' | 'schedule' | 'leave' | 'agenda'

export default function StaffProfilePage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const s = useDB((st) => st.staff.find((x) => x.id === id))
  const role = useDB((st) => st.roles.find((r) => r.id === s?.roleId))
  const account = useDB((st) => st.users.find((u) => u.staffId === id))
  const appts = useDB((st) => st.appointments)
  const invoices = useDB((st) => st.invoices)
  const leaves = useDB((st) => st.leaves)
  const [edit, setEdit] = useState(false)
  const tab = (params.get('tab') as Tab) || 'overview'
  const setTab = (t: Tab) => { params.set('tab', t); setParams(params, { replace: true }) }

  const stats = useMemo(() => {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
    const mine = appts.filter((a) => a.dentistId === id)
    const month = mine.filter((a) => a.start >= monthStart && a.start <= now.toISOString())
    const yearStart = new Date(now.getFullYear(), 0, 1).toISOString().slice(0, 10)
    const myApptIds = new Set(mine.map((a) => a.id))
    const revenue = invoices.filter((i) => i.status === 'issued' && i.appointmentId && myApptIds.has(i.appointmentId) && i.issueDate >= yearStart).reduce((a, i) => a + i.lines.reduce((x, l) => x + l.qty * l.unitPrice * (1 - l.discountPct / 100), 0), 0)
    return {
      month: month.length,
      completed: month.filter((a) => a.status === 'completed').length,
      noShow: month.filter((a) => a.status === 'no_show').length,
      upcoming: mine.filter((a) => a.start > now.toISOString() && ['scheduled', 'confirmed'].includes(a.status)).length,
      revenue,
    }
  }, [appts, invoices, id])

  if (!s) return <Card className="mx-auto mt-10 max-w-lg"><EmptyState title="Persona non trovata" action={<Link to="/staff"><Button>Torna al personale</Button></Link>} /></Card>
  const tabs = [
    { id: 'overview' as const, label: 'Panoramica', icon: <UserRound /> },
    { id: 'schedule' as const, label: 'Turni', icon: <Clock /> },
    { id: 'leave' as const, label: 'Assenze', icon: <CalendarOff /> },
    { id: 'agenda' as const, label: 'Agenda', icon: <CalendarClock />, hidden: !s.bookable || !can('appointments.view') },
  ]
  const myLeaves = leaves.filter((l) => l.staffId === id).sort((a, b) => b.from.localeCompare(a.from))

  return (
    <div>
      <nav aria-label="Percorso" className="mb-3 text-xs text-muted"><Link to="/staff" className="hover:text-ink">Personale</Link> <span className="mx-1">/</span> <span className="text-ink">{fullName(s, true)}</span></nav>
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar first={s.firstName} last={s.lastName} color={s.color} size="xl" />
          <div className="min-w-0 flex-1 basis-60">
            <div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-bold">{fullName(s, true)}</h1><StatusBadge def={staffStatus[s.status]} /></div>
            <p className="text-[13.5px] text-muted">{s.position}{s.specialization ? ` · ${s.specialization}` : ''}</p>
            <p className="mt-1 flex flex-wrap gap-x-4 text-[13px] text-muted">
              <a href={`mailto:${s.email}`} className="inline-flex items-center gap-1 hover:text-ink"><Mail className="size-3.5" />{s.email}</a>
              {s.phone && <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1 hover:text-ink"><Phone className="size-3.5" />{s.phone}</a>}
            </p>
          </div>
          {can('staff.manage') && <Button icon={<Pencil className="size-4" />} onClick={() => setEdit(true)}>Modifica profilo</Button>}
        </div>
      </Card>
      <Tabs tabs={tabs} value={tabs.find((t) => t.id === tab && !t.hidden) ? tab : 'overview'} onChange={setTab} className="mt-6 mb-5" layoutId="staff-profile-tabs" />

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Dettagli" />
            <CardBody>
              <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                <KeyValue label="Codice"><span className="font-mono text-xs">{s.code}</span></KeyValue>
                <KeyValue label="In servizio dal">{formatDate(s.joinedAt)}</KeyValue>
                <KeyValue label="Ruolo nel gestionale">{role?.name}</KeyValue>
                <KeyValue label="Prenotabile in agenda">{s.bookable ? 'Sì' : 'No'}</KeyValue>
                {s.bio && <KeyValue label="Note" className="sm:col-span-2">{s.bio}</KeyValue>}
              </dl>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Accesso al gestionale" />
            <CardBody className="space-y-3 text-[13px]">
              {account ? (
                <>
                  <div className="flex items-center justify-between"><span className="text-muted">Account</span><Badge tone={account.active ? 'success' : 'neutral'}>{account.active ? 'Attivo' : 'Disattivato'}</Badge></div>
                  <div className="flex items-center justify-between"><span className="text-muted">Email di accesso</span><span>{account.email}</span></div>
                  <div className="flex items-center justify-between"><span className="text-muted">Ultimo accesso</span><span>{account.lastLoginAt ? relativeTime(account.lastLoginAt) : 'Mai'}</span></div>
                  {can('users.manage') && <Link to="/roles" className="block pt-1 text-xs font-medium text-teal-700 hover:underline">Gestisci utenti e ruoli →</Link>}
                </>
              ) : <p className="text-muted">Nessun account di accesso.{can('users.manage') && <> <Link to="/roles?tab=users" className="font-medium text-teal-700 hover:underline">Crea account</Link></>}</p>}
            </CardBody>
          </Card>
          {s.bookable && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:col-span-3">
              {[
                { l: 'Appuntamenti questo mese', v: String(stats.month) },
                { l: 'Completati questo mese', v: String(stats.completed) },
                { l: 'In programma', v: String(stats.upcoming) },
                ...(can('billing.view') ? [{ l: 'Fatturato anno (imponibile)', v: formatEUR(stats.revenue) }] : [{ l: 'Non presentati (mese)', v: String(stats.noShow) }]),
              ].map((k) => <Card key={k.l} className="p-4"><p className="text-xs text-muted">{k.l}</p><p className="mt-1 font-display text-xl font-bold tabular">{k.v}</p></Card>)}
            </div>
          )}
        </div>
      )}
      {tab === 'schedule' && <ScheduleEditor staffId={s.id} schedule={s.schedule} editable={can('staff.manage')} />}
      {tab === 'leave' && (
        <Card>
          <CardHeader title="Assenze" actions={<Link to="/staff?tab=leave"><Button size="sm">Richieste assenza</Button></Link>} />
          {myLeaves.length === 0 ? <EmptyState title="Nessuna assenza registrata" /> : (
            <ul className="divide-y divide-line">
              {myLeaves.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-[13px]">
                  <span className="w-48 tabular">{formatDate(l.from)}{l.to !== l.from ? ` → ${formatDate(l.to)}` : ''}</span>
                  <span className="flex-1">{leaveType[l.type]}{l.note ? <span className="text-muted"> · {l.note}</span> : ''}</span>
                  <StatusBadge def={leaveStatus[l.status]} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {tab === 'agenda' && <StaffAgenda staffId={s.id} />}
      <StaffForm open={edit} onClose={() => setEdit(false)} staff={s} />
    </div>
  )
}

function ScheduleEditor({ staffId, schedule, editable }: { staffId: string; schedule: WeekSchedule; editable: boolean }) {
  const toast = useToast()
  const [draft, setDraft] = useState<WeekSchedule>(schedule)
  const [busy, setBusy] = useState(false)
  useEffect(() => setDraft(schedule), [schedule])
  const dirty = JSON.stringify(draft) !== JSON.stringify(schedule)
  const days = [1, 2, 3, 4, 5, 6, 0]
  const upd = (d: number, i: number, k: 'start' | 'end', v: string) => setDraft((s) => ({ ...s, [d]: (s[d] ?? []).map((r, j) => (j === i ? { ...r, [k]: v } : r)) }))
  const add = (d: number) => setDraft((s) => { const cur = s[d] ?? []; const last = cur[cur.length - 1]; return { ...s, [d]: [...cur, last ? { start: last.end < '14:00' ? '14:00' : last.end, end: '18:00' } : { start: '09:00', end: '13:00' }] } })
  const remove = (d: number, i: number) => setDraft((s) => ({ ...s, [d]: (s[d] ?? []).filter((_, j) => j !== i) }))
  const save = async () => {
    setBusy(true)
    try { await saveSchedule(staffId, draft); toast.success('Turni aggiornati', 'Le disponibilità in agenda sono state aggiornate.') } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <Card>
      <CardHeader title="Turni settimanali" description="Le fasce orarie determinano gli slot prenotabili in agenda" actions={editable && <div className="flex gap-2">{dirty && <Button size="sm" variant="ghost" onClick={() => setDraft(schedule)}>Annulla modifiche</Button>}<Button size="sm" variant="primary" disabled={!dirty} loading={busy} onClick={save}>Salva turni</Button></div>} />
      <ul className="divide-y divide-line">
        {days.map((d) => (
          <li key={d} className="flex flex-wrap items-center gap-3 px-5 py-3">
            <span className="w-24 text-[13px] font-medium">{WEEKDAYS_LONG[d]}</span>
            <div className="flex flex-1 flex-wrap items-center gap-2">
              {(draft[d] ?? []).length === 0 && <span className="text-[13px] text-subtle">Non in turno</span>}
              {(draft[d] ?? []).map((r, i) => (
                <div key={i} className="flex items-center gap-1 rounded-lg border border-line bg-canvas/60 p-1">
                  <Input aria-label={`${WEEKDAYS_LONG[d]} fascia ${i + 1} inizio`} type="time" step={900} value={r.start} disabled={!editable} onChange={(e) => upd(d, i, 'start', e.target.value)} className="h-8 w-[104px] text-xs" />
                  <span className="text-xs text-muted">–</span>
                  <Input aria-label={`${WEEKDAYS_LONG[d]} fascia ${i + 1} fine`} type="time" step={900} value={r.end} disabled={!editable} onChange={(e) => upd(d, i, 'end', e.target.value)} className="h-8 w-[104px] text-xs" />
                  {editable && <IconButton size="sm" label="Rimuovi fascia" onClick={() => remove(d, i)}><Trash2 className="size-3.5" /></IconButton>}
                </div>
              ))}
              {editable && (draft[d] ?? []).length < 3 && <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => add(d)}>Fascia</Button>}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function StaffAgenda({ staffId }: { staffId: string }) {
  const appts = useDB((s) => s.appointments)
  const pMap = usePatientMap()
  const tMap = useTreatmentMap()
  const now = new Date().toISOString()
  const list = appts.filter((a) => a.dentistId === staffId && a.end >= now && a.status !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start)).slice(0, 30)
  return (
    <Card>
      <CardHeader title="Prossimi appuntamenti" actions={<Link to="/calendar"><Button size="sm">Apri agenda</Button></Link>} />
      {list.length === 0 ? <EmptyState title="Nessun appuntamento in programma" /> : (
        <ul className="divide-y divide-line">
          {list.map((a) => (
            <li key={a.id}>
              <Link to={`/appointments?open=${a.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 text-[13px] hover:bg-canvas">
                <span className="w-40 tabular">{formatDate(a.start)} {formatTime(a.start)}–{formatTime(a.end)}</span>
                <span className="flex-1 font-medium">{fullName(pMap.get(a.patientId))} <span className="font-normal text-muted">· {tMap.get(a.treatmentId ?? '')?.name}</span></span>
                <StatusBadge def={appointmentStatus[a.status]} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="border-t border-line px-5 py-2 text-[11px] text-subtle">Aggiornato {formatDateTime(now)}</p>
    </Card>
  )
}
