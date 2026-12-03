import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { Archive, ArchiveRestore, Download, Eye, MoreHorizontal, Pencil, Plus, Users } from 'lucide-react'
import type { Patient } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useDentists, useStaffMap, useVisibleAppointments, useVisiblePatients } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { Card } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { StatusBadge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Feedback'
import { Menu } from '@/components/ui/Menu'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { PatientForm } from './PatientForm'
import { gender, patientStatus } from '@/lib/labels'
import { fullName } from '@/services/derived'
import { setPatientStatus } from '@/services/clinic'
import { audit } from '@/services/context'
import { addDays, ageFrom, toISODate } from '@/utils/date'
import { formatDate, formatDateTime } from '@/utils/format'
import { exportCSV } from '@/utils/csv'

type Row = Patient & { lastVisit?: string; nextAppt?: string; name: string }
const col = createColumnHelper<Row>()

export default function PatientsPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const patients = useVisiblePatients()
  const appts = useVisibleAppointments()
  const dentists = useDentists()
  const sMap = useStaffMap()
  const hydrated = useDB((s) => s.hydrated)
  const [q, setQ] = useState(params.get('q') ?? '')
  const [status, setStatus] = useState('active')
  const [reg, setReg] = useState('all')
  const [dentist, setDentist] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Patient | undefined>()

  useEffect(() => {
    if (params.get('new') === '1' && can('patients.create')) {
      setEditing(undefined)
      setFormOpen(true)
      params.delete('new')
      setParams(params, { replace: true })
    }
  }, [params, setParams, can])

  const rows = useMemo<Row[]>(() => {
    const nowIso = new Date().toISOString()
    const last = new Map<string, string>()
    const next = new Map<string, string>()
    for (const a of appts) {
      if (a.status === 'completed' && (last.get(a.patientId) ?? '') < a.start) last.set(a.patientId, a.start)
      if (a.start > nowIso && ['scheduled', 'confirmed'].includes(a.status)) {
        const n = next.get(a.patientId)
        if (!n || a.start < n) next.set(a.patientId, a.start)
      }
    }
    return patients.map((p) => ({ ...p, name: `${p.lastName} ${p.firstName}`, lastVisit: last.get(p.id), nextAppt: next.get(p.id) }))
  }, [patients, appts])

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase()
    const since = reg === 'all' ? '' : toISODate(addDays(new Date(), -Number(reg)))
    return rows.filter((r) => {
      if (status !== 'all' && r.status !== status) return false
      if (since && r.registeredAt < since) return false
      if (dentist !== 'all' && r.assignedDentistId !== dentist) return false
      if (t && !`${r.firstName} ${r.lastName} ${r.lastName} ${r.firstName} ${r.code} ${r.phone} ${r.email}`.toLowerCase().includes(t)) return false
      return true
    })
  }, [rows, q, status, reg, dentist])

  const archive = async (p: Patient) => {
    const res = await confirm({
      title: `Archiviare ${fullName(p)}?`,
      description: 'Il paziente non comparirà più negli elenchi attivi. Cartella clinica, fatture e documenti restano conservati secondo il periodo di conservazione previsto e possono essere ripristinati.',
      confirmLabel: 'Archivia paziente',
    })
    if (!res.ok) return
    try {
      await setPatientStatus(p.id, 'archived')
      toast.success('Paziente archiviato', fullName(p))
    } catch (e) { toast.fromError(e, 'Archiviazione non riuscita') }
  }
  const restore = async (p: Patient) => {
    try {
      await setPatientStatus(p.id, 'active')
      toast.success('Paziente riattivato', fullName(p))
    } catch (e) { toast.fromError(e) }
  }

  const columns = useMemo(() => [
    col.accessor('code', { header: 'ID', cell: (c) => <span className="font-mono text-xs whitespace-nowrap text-muted">{c.getValue()}</span> }),
    col.accessor('name', {
      header: 'Paziente',
      cell: ({ row: { original: p } }) => (
        <div className="flex items-center gap-2.5">
          <Avatar first={p.firstName} last={p.lastName} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{p.lastName} {p.firstName}</p>
            {p.alerts.length > 0 && can('clinical.view') && <p className="truncate text-[11px] text-danger">⚠ {p.alerts[0]}</p>}
          </div>
        </div>
      ),
    }),
    col.accessor('phone', { header: 'Telefono', cell: (c) => <span className="whitespace-nowrap tabular">{c.getValue()}</span> }),
    col.accessor('email', { header: 'Email', cell: (c) => <span className="block max-w-[200px] truncate text-muted">{c.getValue() || '—'}</span> }),
    col.accessor('dob', { header: 'Data di nascita', cell: (c) => <span className="whitespace-nowrap tabular">{formatDate(c.getValue())} <span className="text-muted">({ageFrom(c.getValue())})</span></span> }),
    col.accessor('gender', { header: 'Sesso', cell: (c) => <span className="text-muted">{c.getValue() === 'X' ? '—' : gender[c.getValue()].charAt(0)}</span> }),
    col.accessor('lastVisit', { header: 'Ultima visita', sortUndefined: 'last', cell: (c) => <span className="whitespace-nowrap tabular">{formatDate(c.getValue())}</span> }),
    col.accessor('nextAppt', { header: 'Prossimo app.', sortUndefined: 'last', cell: (c) => <span className="whitespace-nowrap tabular">{c.getValue() ? formatDateTime(c.getValue()) : '—'}</span> }),
    col.accessor('registeredAt', { header: 'Registrato', cell: (c) => <span className="whitespace-nowrap text-muted tabular">{formatDate(c.getValue())}</span> }),
    col.accessor('status', { header: 'Stato', cell: (c) => <StatusBadge def={patientStatus[c.getValue()]} /> }),
    col.display({
      id: 'actions',
      header: () => <span className="sr-only">Azioni</span>,
      meta: { align: 'right' },
      cell: ({ row: { original: p } }) => (
        <Menu
          trigger={(t) => <IconButton {...t} label={`Azioni per ${fullName(p)}`} size="sm"><MoreHorizontal className="size-4" /></IconButton>}
          items={[
            { label: 'Apri scheda', icon: <Eye />, onSelect: () => navigate(`/patients/${p.id}`) },
            { label: 'Modifica anagrafica', icon: <Pencil />, disabled: !can('patients.edit'), onSelect: () => { setEditing(p); setFormOpen(true) } },
            { type: 'separator' },
            p.status === 'archived'
              ? { label: 'Ripristina', icon: <ArchiveRestore />, disabled: !can('patients.archive'), onSelect: () => restore(p) }
              : { label: 'Archivia', icon: <Archive />, danger: true, disabled: !can('patients.archive'), onSelect: () => archive(p) },
          ]}
        />
      ),
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [can])

  const doExport = () => {
    exportCSV(`pazienti_${toISODate(new Date())}`, [
      { header: 'ID', value: (r: Row) => r.code },
      { header: 'Cognome', value: (r: Row) => r.lastName },
      { header: 'Nome', value: (r: Row) => r.firstName },
      { header: 'Telefono', value: (r: Row) => r.phone },
      { header: 'Email', value: (r: Row) => r.email },
      { header: 'Data di nascita', value: (r: Row) => formatDate(r.dob) },
      { header: 'Sesso', value: (r: Row) => r.gender },
      { header: 'Ultima visita', value: (r: Row) => (r.lastVisit ? formatDate(r.lastVisit) : '') },
      { header: 'Prossimo appuntamento', value: (r: Row) => (r.nextAppt ? formatDateTime(r.nextAppt) : '') },
      { header: 'Medico di riferimento', value: (r: Row) => fullName(sMap.get(r.assignedDentistId ?? '')) },
      { header: 'Stato', value: (r: Row) => patientStatus[r.status].label },
    ], filtered)
    audit({ action: 'Esportazione CSV', module: 'Pazienti', details: `${filtered.length} pazienti (solo dati anagrafici)` })
    toast.success('Esportazione completata', `${filtered.length} pazienti, solo dati anagrafici.`)
  }

  const counts = useMemo(() => ({
    active: rows.filter((r) => r.status === 'active').length,
    inactive: rows.filter((r) => r.status === 'inactive').length,
    archived: rows.filter((r) => r.status === 'archived').length,
  }), [rows])
  const filtersOn = q || status !== 'active' || reg !== 'all' || dentist !== 'all'

  return (
    <div>
      <PageHeader
        title="Pazienti"
        description={`${counts.active} attivi · ${counts.inactive} inattivi · ${counts.archived} archiviati${!can('patients.viewAll') ? ' · vedi solo i pazienti a te assegnati' : ''}`}
        actions={
          <>
            {can('data.export') && <Button icon={<Download className="size-4" />} onClick={doExport} disabled={!filtered.length}>Esporta CSV</Button>}
            {can('patients.create') && <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => { setEditing(undefined); setFormOpen(true) }}>Registra paziente</Button>}
          </>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <SearchInput value={q} onChange={setQ} placeholder="Cerca per nome, ID, telefono, email…" />
          <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Tutti gli stati' }, { value: 'active', label: 'Attivi' }, { value: 'inactive', label: 'Inattivi' }, { value: 'archived', label: 'Archiviati' }]} />
          <FilterSelect label="Registrazione" value={reg} onChange={setReg} options={[{ value: 'all', label: 'Qualsiasi registrazione' }, { value: '7', label: 'Ultimi 7 giorni' }, { value: '30', label: 'Ultimi 30 giorni' }, { value: '90', label: 'Ultimi 90 giorni' }, { value: '365', label: 'Ultimo anno' }]} />
          <FilterSelect label="Medico" value={dentist} onChange={setDentist} options={[{ value: 'all', label: 'Tutti i medici' }, ...dentists.map((d) => ({ value: d.id, label: fullName(d, true) }))]} />
          {filtersOn && <Button variant="ghost" size="sm" onClick={() => { setQ(''); setStatus('active'); setReg('all'); setDentist('all') }}>Azzera filtri</Button>}
          <span className="ml-auto text-xs text-muted tabular">{filtered.length} risultati</span>
        </div>
        <DataTable
          data={filtered}
          columns={columns}
          loading={!hydrated}
          resetKey={`${q}|${status}|${reg}|${dentist}`}
          initialSort={params.get('sort') === 'new' ? [{ id: 'registeredAt', desc: true }] : [{ id: 'name', desc: false }]}
          onRowClick={(p) => navigate(`/patients/${p.id}`)}
          minWidth={1100}
          mobileCard={(p) => (
            <div className="flex items-center gap-3">
              <Avatar first={p.firstName} last={p.lastName} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.lastName} {p.firstName}</p>
                <p className="truncate text-xs text-muted">{p.code} · {p.phone}</p>
                <p className="truncate text-xs text-muted">Prossimo: {p.nextAppt ? formatDateTime(p.nextAppt) : '—'}</p>
              </div>
              <StatusBadge def={patientStatus[p.status]} />
            </div>
          )}
          empty={
            <EmptyState
              icon={<Users className="size-5" />}
              title={filtersOn ? 'Nessun paziente corrisponde ai filtri' : 'Nessun paziente registrato'}
              description={filtersOn ? 'Prova a modificare la ricerca o azzerare i filtri.' : 'Registra il primo paziente per iniziare.'}
              action={filtersOn ? <Button onClick={() => { setQ(''); setStatus('all'); setReg('all'); setDentist('all') }}>Azzera filtri</Button> : can('patients.create') ? <Button variant="primary" onClick={() => setFormOpen(true)}>Registra paziente</Button> : undefined}
            />
          }
        />
      </Card>
      <PatientForm open={formOpen} onClose={() => setFormOpen(false)} patient={editing} onSaved={(p) => !editing && navigate(`/patients/${p.id}`)} />
    </div>
  )
}
