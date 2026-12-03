import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarOff, CalendarRange, Check, Clock, Plus, Trash2, UserPlus, Users, X } from 'lucide-react'
import type { Leave, LeaveType } from '@/types'
import { useDB } from '@/store/db'
import { useCan, useCurrentUser } from '@/hooks/useAuth'
import { useStaffMap } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { Card } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/Feedback'
import { Tabs, Segmented } from '@/components/ui/Tabs'
import { Modal } from '@/components/ui/Overlay'
import { Field, Input, Select, Textarea } from '@/components/ui/Form'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { leaveStatus, leaveType, staffStatus } from '@/lib/labels'
import { fullName, isOnLeave } from '@/services/derived'
import { decideLeave, removeHoliday, requestLeave, saveHoliday } from '@/services/operations'
import { diffDays, toISODate, WEEKDAYS_SHORT } from '@/utils/date'
import { formatDate, formatDateLong, relativeTime } from '@/utils/format'
import { StaffForm } from './StaffForm'

type Tab = 'team' | 'shifts' | 'leave' | 'closures'

export default function StaffPage() {
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const tab = (params.get('tab') as Tab) || 'team'
  const setTab = (t: Tab) => { params.set('tab', t); setParams(params, { replace: true }) }
  const [newOpen, setNewOpen] = useState(false)
  const pending = useDB((s) => s.leaves.filter((l) => l.status === 'pending').length)
  useEffect(() => {
    if (params.get('new') === '1') { if (can('staff.manage')) setNewOpen(true); params.delete('new'); setParams(params, { replace: true }) }
  }, [params]) // eslint-disable-line react-hooks/exhaustive-deps
  const tabs = [
    { id: 'team' as const, label: 'Personale', icon: <Users /> },
    { id: 'shifts' as const, label: 'Turni', icon: <Clock /> },
    { id: 'leave' as const, label: 'Assenze', icon: <CalendarOff />, count: pending || undefined },
    { id: 'closures' as const, label: 'Chiusure studio', icon: <CalendarRange /> },
  ]
  return (
    <div>
      <PageHeader title="Personale" description="Team dello studio, turni, assenze e chiusure"
        actions={can('staff.manage') && <Button variant="primary" icon={<UserPlus className="size-4" />} onClick={() => setNewOpen(true)}>Aggiungi personale</Button>} />
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-5" layoutId="staff-tabs" />
      {tab === 'team' && <TeamTab />}
      {tab === 'shifts' && <ShiftsTab />}
      {tab === 'leave' && <LeaveTab />}
      {tab === 'closures' && <ClosuresTab />}
      <StaffForm open={newOpen} onClose={() => setNewOpen(false)} />
    </div>
  )
}

function TeamTab() {
  const staff = useDB((s) => s.staff)
  const roles = useDB((s) => s.roles)
  const users = useDB((s) => s.users)
  const leaves = useDB((s) => s.leaves)
  const [q, setQ] = useState('')
  const [role, setRole] = useState('all')
  const [status, setStatus] = useState('current')
  const today = toISODate(new Date())
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return staff
      .filter((s) => (role === 'all' || s.roleId === role) && (status === 'all' || (status === 'current' ? s.status !== 'inactive' : s.status === status)))
      .filter((s) => !t || `${s.firstName} ${s.lastName} ${s.position} ${s.specialization ?? ''} ${s.email}`.toLowerCase().includes(t))
      .sort((a, b) => Number(b.bookable) - Number(a.bookable) || a.lastName.localeCompare(b.lastName))
  }, [staff, q, role, status])
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Cerca per nome, mansione…" />
        <FilterSelect label="Ruolo" value={role} onChange={setRole} options={[{ value: 'all', label: 'Tutti i ruoli' }, ...roles.map((r) => ({ value: r.id, label: r.name }))]} />
        <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'current', label: 'Attuali' }, { value: 'all', label: 'Tutti' }, { value: 'active', label: 'In servizio' }, { value: 'on_leave', label: 'In assenza' }, { value: 'inactive', label: 'Non attivi' }]} />
        <span className="ml-auto text-xs text-muted">{list.length} persone</span>
      </div>
      {list.length === 0 ? <Card><EmptyState title="Nessun risultato" description="Nessun membro del personale corrisponde ai filtri." /></Card> : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((s) => {
            const acc = users.find((u) => u.staffId === s.id)
            const away = isOnLeave(s.id, today, leaves)
            return (
              <Link key={s.id} to={`/staff/${s.id}`} className="group rounded-xl border border-line bg-white p-5 shadow-card transition-shadow hover:shadow-md">
                <div className="flex items-start gap-3">
                  <Avatar first={s.firstName} last={s.lastName} size="lg" color={s.color} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold group-hover:underline">{fullName(s, true)}</p>
                    <p className="truncate text-[13px] text-muted">{s.position}</p>
                    {s.specialization && <p className="truncate text-xs text-subtle">{s.specialization}</p>}
                  </div>
                  <StatusBadge def={away && s.status === 'active' ? staffStatus.on_leave : staffStatus[s.status]} />
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  <Badge tone="primary">{roles.find((r) => r.id === s.roleId)?.name}</Badge>
                  {s.bookable && <Badge tone="teal">In agenda</Badge>}
                  {!acc ? <Badge>Senza accesso</Badge> : !acc.active ? <Badge tone="warning">Accesso disattivato</Badge> : null}
                </div>
                <p className="mt-3 truncate text-xs text-muted">{s.email} · {s.phone}</p>
                {acc?.lastLoginAt && <p className="text-[11px] text-subtle">Ultimo accesso {relativeTime(acc.lastLoginAt)}</p>}
              </Link>
            )
          })}
        </div>
      )}
    </>
  )
}

function ShiftsTab() {
  const staff = useDB((s) => s.staff).filter((s) => s.status !== 'inactive')
  const leaves = useDB((s) => s.leaves)
  const navigate = useNavigate()
  const days = [1, 2, 3, 4, 5, 6]
  const hours = (r: { start: string; end: string }[]) => r.reduce((a, x) => a + (Number(x.end.slice(0, 2)) * 60 + Number(x.end.slice(3)) - Number(x.start.slice(0, 2)) * 60 - Number(x.start.slice(3))), 0) / 60
  const today = toISODate(new Date())
  return (
    <Card>
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[860px] text-[13px]">
          <thead>
            <tr className="border-b border-line bg-canvas/70 text-left text-[11.5px] tracking-wide text-muted uppercase">
              <th className="px-4 py-2.5">Persona</th>
              {days.map((d) => <th key={d} className="px-3 py-2.5">{WEEKDAYS_SHORT[d]}</th>)}
              <th className="px-4 py-2.5 text-right">Ore/sett.</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-canvas" onClick={() => navigate(`/staff/${s.id}?tab=schedule`)}>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: s.color }} /><span className="font-medium">{fullName(s, true)}</span>{isOnLeave(s.id, today, leaves) && <Badge tone="warning">Assente oggi</Badge>}</div>
                  <p className="pl-4 text-xs text-muted">{s.position}</p>
                </td>
                {days.map((d) => (
                  <td key={d} className="px-3 py-2.5 align-top text-xs tabular">
                    {(s.schedule[d] ?? []).length ? s.schedule[d].map((r, i) => <p key={i}>{r.start}–{r.end}</p>) : <span className="text-subtle">—</span>}
                  </td>
                ))}
                <td className="px-4 py-2.5 text-right font-medium tabular">{days.reduce((a, d) => a + hours(s.schedule[d] ?? []), 0).toFixed(1).replace('.', ',')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-2.5 text-xs text-muted">Clicca su una persona per modificare i turni settimanali.</p>
    </Card>
  )
}

function LeaveTab() {
  const can = useCan()
  const cu = useCurrentUser()
  const toast = useToast()
  const confirm = useConfirm()
  const leaves = useDB((s) => s.leaves)
  const staff = useDB((s) => s.staff)
  const sMap = useStaffMap()
  const [scope, setScope] = useState<'pending' | 'upcoming' | 'past'>('pending')
  const [open, setOpen] = useState(false)
  const today = toISODate(new Date())
  const list = leaves
    .filter((l) => (can('leave.approve') || can('staff.manage') || l.staffId === cu?.staff.id))
    .filter((l) => (scope === 'pending' ? l.status === 'pending' : scope === 'upcoming' ? l.status !== 'pending' && l.to >= today : l.to < today))
    .sort((a, b) => (scope === 'past' ? b.from.localeCompare(a.from) : a.from.localeCompare(b.from)))

  const decide = async (l: Leave, st: 'approved' | 'rejected') => {
    if (st === 'rejected') {
      const r = await confirm({ title: 'Rifiutare la richiesta?', description: `${fullName(sMap.get(l.staffId))} · ${formatDate(l.from)} – ${formatDate(l.to)}`, confirmLabel: 'Rifiuta richiesta' })
      if (!r.ok) return
    }
    try { await decideLeave(l.id, st); toast.success(st === 'approved' ? 'Assenza approvata' : 'Richiesta rifiutata') } catch (e) { toast.fromError(e) }
  }

  const [f, setF] = useState({ staffId: '', type: 'ferie' as LeaveType, from: today, to: today, note: '' })
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    try { await requestLeave({ ...f, staffId: f.staffId || cu!.staff.id }); toast.success('Richiesta inviata', can('leave.approve') ? 'Approvala dalla lista delle richieste.' : 'In attesa di approvazione.'); setOpen(false); setScope('pending') } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <Segmented value={scope} onChange={setScope} options={[{ value: 'pending', label: 'Da approvare' }, { value: 'upcoming', label: 'Programmate' }, { value: 'past', label: 'Storico' }]} />
        <Button className="ml-auto" size="sm" variant="primary" icon={<Plus className="size-3.5" />} onClick={() => { setF({ staffId: cu?.staff.id ?? '', type: 'ferie', from: today, to: today, note: '' }); setOpen(true) }}>Richiedi assenza</Button>
      </div>
      {list.length === 0 ? <EmptyState icon={<CalendarOff className="size-5" />} title={scope === 'pending' ? 'Nessuna richiesta in attesa' : 'Nessuna assenza'} /> : (
        <ul className="divide-y divide-line">
          {list.map((l) => {
            const s = sMap.get(l.staffId)
            return (
              <li key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                {s && <Avatar first={s.firstName} last={s.lastName} color={s.color} />}
                <div className="min-w-0 flex-1 basis-56">
                  <p className="font-medium">{fullName(s, true)} <span className="font-normal text-muted">· {leaveType[l.type]}</span></p>
                  <p className="text-[13px] text-muted tabular">{formatDateLong(l.from)}{l.to !== l.from ? ` → ${formatDateLong(l.to)}` : ''} · {diffDays(l.to, l.from) + 1} giorni</p>
                  {l.note && <p className="text-xs text-subtle">{l.note}</p>}
                </div>
                <StatusBadge def={leaveStatus[l.status]} />
                {l.status === 'pending' && can('leave.approve') && (
                  <div className="flex gap-1.5">
                    <Button size="sm" icon={<X className="size-3.5" />} onClick={() => decide(l, 'rejected')}>Rifiuta</Button>
                    <Button size="sm" variant="teal" icon={<Check className="size-3.5" />} onClick={() => decide(l, 'approved')}>Approva</Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Richiedi assenza" footer={<><Button onClick={() => setOpen(false)}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>Invia richiesta</Button></>}>
        <div className="space-y-4">
          {can('staff.manage') && <Field label="Persona">{(p) => <Select {...p} value={f.staffId} onChange={(e) => setF({ ...f, staffId: e.target.value })}>{staff.filter((s) => s.status !== 'inactive').map((s) => <option key={s.id} value={s.id}>{fullName(s, true)}</option>)}</Select>}</Field>}
          <Field label="Tipo">{(p) => <Select {...p} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as LeaveType })}>{(Object.keys(leaveType) as LeaveType[]).map((t) => <option key={t} value={t}>{leaveType[t]}</option>)}</Select>}</Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Dal" required>{(p) => <Input {...p} type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value, to: e.target.value > f.to ? e.target.value : f.to })} />}</Field>
            <Field label="Al" required error={f.to < f.from ? 'La fine precede l’inizio' : undefined}>{(p) => <Input {...p} type="date" min={f.from} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />}</Field>
          </div>
          <Field label="Note">{(p) => <Textarea {...p} rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />}</Field>
        </div>
      </Modal>
    </Card>
  )
}

function ClosuresTab() {
  const can = useCan()
  const toast = useToast()
  const holidays = useDB((s) => s.holidays)
  const [date, setDate] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPast, setShowPast] = useState(false)
  const today = toISODate(new Date())
  const list = holidays.filter((h) => showPast || h.date >= today).sort((a, b) => a.date.localeCompare(b.date))
  const add = async () => {
    if (!date || !name.trim()) return toast.error('Indica data e motivo della chiusura')
    setBusy(true)
    try { await saveHoliday(date, name.trim()); toast.success('Chiusura aggiunta', 'Il giorno non sarà prenotabile in agenda.'); setDate(''); setName('') } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <Card>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <p className="text-[13px] font-semibold">Festività e chiusure</p>
          <Button size="sm" variant="ghost" onClick={() => setShowPast((v) => !v)}>{showPast ? 'Nascondi passate' : 'Mostra passate'}</Button>
        </div>
        {list.length === 0 ? <EmptyState title="Nessuna chiusura programmata" /> : (
          <ul className="divide-y divide-line">
            {list.map((h) => (
              <li key={h.id} className="flex items-center gap-3 px-5 py-2.5">
                <span className="w-28 text-[13px] font-medium tabular">{formatDate(h.date)}</span>
                <span className="flex-1 text-[13px]">{h.name}</span>
                {can('staff.manage') && h.date >= today && <IconButton size="sm" label={`Rimuovi ${h.name}`} onClick={async () => { try { await removeHoliday(h.id); toast.success('Chiusura rimossa') } catch (e) { toast.fromError(e) } }}><Trash2 className="size-4" /></IconButton>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {can('staff.manage') && (
        <Card className="h-fit p-5">
          <p className="mb-3 text-[13px] font-semibold">Aggiungi chiusura</p>
          <div className="space-y-3">
            <Field label="Data" required>{(p) => <Input {...p} type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
            <Field label="Motivo" required>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="es. Ponte dell’Immacolata" />}</Field>
            <Button variant="primary" className="w-full" loading={busy} onClick={add}>Aggiungi chiusura</Button>
          </div>
        </Card>
      )}
    </div>
  )
}
