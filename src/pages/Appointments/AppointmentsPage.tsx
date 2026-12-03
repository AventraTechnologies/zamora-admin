import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { BellRing, CalendarClock, Download, Plus } from 'lucide-react'
import type { Appointment, AppointmentStatus } from '@/types'
import { useCan } from '@/hooks/useAuth'
import { useDentists, usePatientMap, useStaffMap, useTreatmentMap, useVisibleAppointments } from '@/hooks/data'
import { useDB } from '@/store/db'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { DateRangePicker, presetRange, type DateRangeValue } from '@/components/common/DateRange'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Feedback'
import { Segmented } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/Toast'
import { useAppointmentPanels } from '@/components/appointments/useAppointmentPanels'
import { appointmentStatus, appointmentType } from '@/lib/labels'
import { fullName } from '@/services/derived'
import { audit } from '@/services/context'
import { addDays, toISODate } from '@/utils/date'
import { formatDate, formatTime } from '@/utils/format'
import { exportCSV } from '@/utils/csv'

type Row = Appointment & { patientName: string; dentistName: string; treatmentName: string; pendingComms: number }
const col = createColumnHelper<Row>()

const SCOPES = [
  { value: 'upcoming', label: 'In arrivo' },
  { value: 'today', label: 'Oggi' },
  { value: 'past', label: 'Passati' },
  { value: 'range', label: 'Periodo' },
] as const
type Scope = (typeof SCOPES)[number]['value']

export default function AppointmentsPage() {
  const [params] = useSearchParams()
  const can = useCan()
  const toast = useToast()
  const appts = useVisibleAppointments()
  const pMap = usePatientMap()
  const sMap = useStaffMap()
  const tMap = useTreatmentMap()
  const rooms = useDB((s) => s.rooms)
  const dentists = useDentists()
  const { openDetail, openNew, panels } = useAppointmentPanels()
  const initialStatus = params.get('status')
  const [scope, setScope] = useState<Scope>(initialStatus === 'completed' ? 'past' : 'upcoming')
  const [range, setRange] = useState<DateRangeValue>(() => presetRange('30d'))
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<string>(initialStatus ?? 'all')
  const [dentist, setDentist] = useState('all')
  const [type, setType] = useState('all')
  const [remindersOnly, setRemindersOnly] = useState(params.get('filter') === 'reminders')

  const rows = useMemo<Row[]>(() => {
    const nowIso = new Date().toISOString()
    const today = toISODate(new Date())
    const t = q.trim().toLowerCase()
    return appts
      .filter((a) => {
        const day = toISODate(new Date(a.start))
        if (scope === 'upcoming' && a.end < nowIso) return false
        if (scope === 'today' && day !== today) return false
        if (scope === 'past' && a.start >= nowIso) return false
        if (scope === 'range' && (day < range.from || day > range.to)) return false
        if (status !== 'all' && a.status !== status) return false
        if (dentist !== 'all' && a.dentistId !== dentist) return false
        if (type !== 'all' && a.type !== type) return false
        if (remindersOnly && !a.communications.some((c) => c.status === 'pending')) return false
        return true
      })
      .map((a) => ({
        ...a,
        patientName: fullName(pMap.get(a.patientId)),
        dentistName: fullName(sMap.get(a.dentistId), true),
        treatmentName: tMap.get(a.treatmentId ?? '')?.name ?? '',
        pendingComms: a.communications.filter((c) => c.status === 'pending').length,
      }))
      .filter((r) => !t || `${r.code} ${r.patientName} ${r.treatmentName} ${r.notes}`.toLowerCase().includes(t))
  }, [appts, scope, range, status, dentist, type, remindersOnly, q, pMap, sMap, tMap])

  const columns = useMemo(() => [
    col.accessor('start', {
      header: 'Data e ora',
      cell: ({ row: { original: a } }) => (
        <div className="whitespace-nowrap">
          <p className="font-medium tabular">{formatDate(a.start)}</p>
          <p className="text-xs text-muted tabular">{formatTime(a.start)}–{formatTime(a.end)}</p>
        </div>
      ),
    }),
    col.accessor('patientName', { header: 'Paziente', cell: ({ row: { original: a } }) => <div><p className="font-medium text-ink">{a.patientName}</p><p className="font-mono text-[11px] text-muted">{a.code}</p></div> }),
    col.accessor('dentistName', { header: 'Medico', cell: ({ row: { original: a } }) => <span className="flex items-center gap-1.5 whitespace-nowrap"><span className="size-2 rounded-full" style={{ background: sMap.get(a.dentistId)?.color }} />{a.dentistName}</span> }),
    col.accessor('treatmentName', { header: 'Trattamento', cell: (c) => <span className="block max-w-[220px] truncate">{c.getValue() || '—'}</span> }),
    col.accessor('roomId', { header: 'Sala', cell: (c) => <span className="whitespace-nowrap text-muted">{rooms.find((r) => r.id === c.getValue())?.name}</span> }),
    col.accessor('type', { header: 'Tipo', cell: (c) => <span className="whitespace-nowrap text-muted">{appointmentType[c.getValue()]}</span> }),
    col.accessor('status', { header: 'Stato', cell: (c) => <StatusBadge def={appointmentStatus[c.getValue()]} /> }),
    col.accessor('pendingComms', { header: 'Avvisi', cell: (c) => (c.getValue() ? <Badge tone="warning"><BellRing className="size-3" />{c.getValue()} da inviare</Badge> : <span className="text-subtle">—</span>) }),
  ], [sMap, rooms])

  const doExport = () => {
    exportCSV(`appuntamenti_${toISODate(new Date())}`, [
      { header: 'Codice', value: (r: Row) => r.code },
      { header: 'Data', value: (r: Row) => formatDate(r.start) },
      { header: 'Inizio', value: (r: Row) => formatTime(r.start) },
      { header: 'Fine', value: (r: Row) => formatTime(r.end) },
      { header: 'Paziente', value: (r: Row) => r.patientName },
      { header: 'Medico', value: (r: Row) => r.dentistName },
      { header: 'Trattamento', value: (r: Row) => r.treatmentName },
      { header: 'Sala', value: (r: Row) => rooms.find((x) => x.id === r.roomId)?.name },
      { header: 'Tipo', value: (r: Row) => appointmentType[r.type] },
      { header: 'Stato', value: (r: Row) => appointmentStatus[r.status].label },
    ], rows)
    audit({ action: 'Esportazione CSV', module: 'Appuntamenti', details: `${rows.length} appuntamenti` })
    toast.success('Esportazione completata', `${rows.length} appuntamenti`)
  }

  const statusOptions = [{ value: 'all', label: 'Tutti gli stati' }, ...(Object.keys(appointmentStatus) as AppointmentStatus[]).map((s) => ({ value: s, label: appointmentStatus[s].label }))]
  const tomorrowCount = appts.filter((a) => toISODate(new Date(a.start)) === toISODate(addDays(new Date(), 1)) && ['scheduled', 'confirmed'].includes(a.status)).length

  return (
    <div>
      <PageHeader
        title="Appuntamenti"
        description={`${rows.length} appuntamenti nella vista · ${tomorrowCount} in programma domani`}
        actions={
          <>
            {can('data.export') && <Button icon={<Download className="size-4" />} onClick={doExport} disabled={!rows.length}>Esporta CSV</Button>}
            {can('appointments.manage') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => openNew()}>Nuovo appuntamento</Button>}
          </>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <Segmented value={scope} onChange={setScope} options={SCOPES.map((s) => ({ value: s.value, label: s.label }))} />
          {scope === 'range' && <DateRangePicker value={range} onChange={setRange} />}
          <SearchInput value={q} onChange={setQ} placeholder="Cerca paziente, codice, trattamento…" />
          <FilterSelect label="Stato" value={status} onChange={setStatus} options={statusOptions} />
          <FilterSelect label="Medico" value={dentist} onChange={setDentist} options={[{ value: 'all', label: 'Tutti i medici' }, ...dentists.map((d) => ({ value: d.id, label: fullName(d, true) }))]} />
          <FilterSelect label="Tipo" value={type} onChange={setType} options={[{ value: 'all', label: 'Tutti i tipi' }, ...Object.entries(appointmentType).map(([k, v]) => ({ value: k, label: v }))]} />
          <Button size="sm" variant={remindersOnly ? 'teal' : 'secondary'} icon={<BellRing className="size-3.5" />} onClick={() => setRemindersOnly((r) => !r)} aria-pressed={remindersOnly}>Promemoria da inviare</Button>
        </div>
        <DataTable
          data={rows}
          columns={columns}
          resetKey={`${scope}|${range.from}|${range.to}|${q}|${status}|${dentist}|${type}|${remindersOnly}`}
          initialSort={[{ id: 'start', desc: scope === 'past' }]}
          onRowClick={(a) => openDetail(a.id)}
          minWidth={1000}
          mobileCard={(a) => (
            <div className="flex items-start gap-3">
              <div className="w-14 shrink-0 text-center"><p className="text-xs text-muted">{formatDate(a.start).slice(0, 5)}</p><p className="font-semibold tabular">{formatTime(a.start)}</p></div>
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{a.patientName}</p><p className="truncate text-xs text-muted">{a.treatmentName || appointmentType[a.type]} · {a.dentistName}</p></div>
              <StatusBadge def={appointmentStatus[a.status]} />
            </div>
          )}
          empty={<EmptyState icon={<CalendarClock className="size-5" />} title="Nessun appuntamento" description="Nessun appuntamento corrisponde ai filtri selezionati." action={can('appointments.manage') ? <Button variant="primary" onClick={() => openNew()}>Nuovo appuntamento</Button> : undefined} />}
        />
      </Card>
      {panels}
    </div>
  )
}
