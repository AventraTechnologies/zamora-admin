import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { BadgeCheck, ClipboardList, FileSearch, NotebookPen, Stethoscope } from 'lucide-react'
import type { ClinicalNote, ClinicalNoteKind } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { useDentists, usePatientMap, useStaffMap, useVisiblePatientIdSet, useVisiblePatients } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { DateRangePicker, presetRange, type DateRangeValue } from '@/components/common/DateRange'
import { StatCard } from '@/components/common/StatCard'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Badge'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Overlay'
import { Field } from '@/components/ui/Form'
import { Combobox } from '@/components/ui/Combobox'
import { Avatar } from '@/components/ui/Avatar'
import { clinicalNoteKind } from '@/lib/labels'
import { fullName } from '@/services/derived'
import { toISODate } from '@/utils/date'
import { formatDateTime } from '@/utils/format'

type Row = ClinicalNote & { patientName: string; authorName: string }
const col = createColumnHelper<Row>()

export default function RecordsPage() {
  const can = useCan()
  const navigate = useNavigate()
  const notes = useDB((s) => s.clinicalNotes)
  const plans = useDB((s) => s.planItems)
  const visible = useVisiblePatientIdSet()
  const patients = useVisiblePatients()
  const pMap = usePatientMap()
  const sMap = useStaffMap()
  const dentists = useDentists()
  const [range, setRange] = useState<DateRangeValue>(() => presetRange('30d'))
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('clinical')
  const [author, setAuthor] = useState('all')
  const [pick, setPick] = useState(false)
  const [picked, setPicked] = useState('')

  const mine = useMemo(() => notes.filter((n) => visible.has(n.patientId)), [notes, visible])
  const rows = useMemo<Row[]>(() => {
    const t = q.trim().toLowerCase()
    return mine
      .filter((n) => {
        const d = toISODate(new Date(n.createdAt))
        if (d < range.from || d > range.to) return false
        if (kind === 'clinical' && (n.kind === 'note' || n.kind === 'communication')) return false
        if (kind !== 'clinical' && kind !== 'all' && n.kind !== kind) return false
        if (author !== 'all' && n.authorId !== author) return false
        return true
      })
      .map((n) => ({ ...n, patientName: fullName(pMap.get(n.patientId)), authorName: fullName(sMap.get(n.authorId), true) }))
      .filter((r) => !t || `${r.patientName} ${r.title} ${r.body} ${r.teeth.join(' ')}`.toLowerCase().includes(t))
  }, [mine, range, kind, author, q, pMap, sMap])

  const inRange = (k: ClinicalNoteKind) => rows.filter((r) => r.kind === k).length
  const openPlans = plans.filter((p) => visible.has(p.patientId) && ['approved', 'in_progress'].includes(p.status)).length

  const columns = useMemo(() => [
    col.accessor('createdAt', { header: 'Data', cell: (c) => <span className="whitespace-nowrap tabular">{formatDateTime(c.getValue())}</span> }),
    col.accessor('patientName', { header: 'Paziente', cell: (c) => <span className="font-medium text-ink">{c.getValue()}</span> }),
    col.accessor('kind', { header: 'Tipo', cell: (c) => <StatusBadge def={clinicalNoteKind[c.getValue()]} /> }),
    col.accessor('title', { header: 'Registrazione', cell: ({ row: { original: r } }) => <div className="max-w-[380px]"><p className="truncate">{r.title}</p><p className="truncate text-xs text-muted">{r.body}</p></div> }),
    col.accessor('teeth', { header: 'Elementi', enableSorting: false, cell: (c) => <span className="text-muted tabular">{c.getValue().length ? c.getValue().join(', ') : '—'}</span> }),
    col.accessor('authorName', { header: 'Autore', cell: (c) => <span className="whitespace-nowrap">{c.getValue()}</span> }),
  ], [])

  return (
    <div>
      <PageHeader
        title="Cartelle cliniche"
        description="Registro delle attività cliniche: esami, diagnosi, osservazioni e procedure eseguite"
        actions={can('clinical.edit') && <Button variant="primary" icon={<NotebookPen className="size-4" />} onClick={() => { setPicked(''); setPick(true) }}>Apri cartella paziente</Button>}
      />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<FileSearch />} label="Esami e visite" value={String(inRange('examination'))} footnote="nel periodo" />
        <StatCard icon={<Stethoscope />} label="Diagnosi" value={String(inRange('diagnosis'))} footnote="nel periodo" />
        <StatCard icon={<BadgeCheck />} label="Procedure eseguite" value={String(inRange('procedure'))} footnote="nel periodo" />
        <StatCard icon={<ClipboardList />} label="Trattamenti da eseguire" value={String(openPlans)} footnote="approvati o in corso" to="/treatments?tab=plans" />
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <DateRangePicker value={range} onChange={setRange} />
          <SearchInput value={q} onChange={setQ} placeholder="Cerca paziente, testo, elemento…" />
          <FilterSelect label="Tipo" value={kind} onChange={setKind} options={[{ value: 'clinical', label: 'Solo clinici' }, { value: 'all', label: 'Tutti i tipi' }, ...(Object.keys(clinicalNoteKind) as ClinicalNoteKind[]).map((k) => ({ value: k, label: clinicalNoteKind[k].label }))]} />
          <FilterSelect label="Autore" value={author} onChange={setAuthor} options={[{ value: 'all', label: 'Tutti i medici' }, ...dentists.map((d) => ({ value: d.id, label: fullName(d, true) }))]} />
        </div>
        <DataTable
          data={rows} columns={columns} resetKey={`${range.from}|${range.to}|${q}|${kind}|${author}`} initialSort={[{ id: 'createdAt', desc: true }]} minWidth={940}
          onRowClick={(r) => navigate(`/patients/${r.patientId}?tab=dental`)}
          mobileCard={(r) => <div><div className="flex items-center justify-between gap-2"><p className="truncate font-medium">{r.patientName}</p><StatusBadge def={clinicalNoteKind[r.kind]} /></div><p className="truncate text-[13px]">{r.title}</p><p className="text-xs text-muted">{formatDateTime(r.createdAt)} · {r.authorName}</p></div>}
          empty={<EmptyState icon={<FileSearch className="size-5" />} title="Nessuna registrazione" description="Nessuna registrazione clinica nel periodo e con i filtri selezionati." />}
        />
      </Card>
      <p className="mt-4 text-xs text-muted">L’accesso alle cartelle cliniche viene registrato nel registro attività. Le procedure risultano eseguite solo quando il medico le registra: i trattamenti pianificati non vengono mai completati automaticamente.</p>

      <Modal open={pick} onClose={() => setPick(false)} title="Apri cartella paziente" size="sm"
        footer={<><Button onClick={() => setPick(false)}>Annulla</Button><Button variant="primary" disabled={!picked} onClick={() => navigate(`/patients/${picked}?tab=dental`)}>Apri cartella</Button></>}>
        <div className="space-y-3">
          <Field label="Paziente" required>{(p) => <Combobox id={p.id} value={picked} onChange={setPicked} placeholder="Cerca per nome o ID…" options={patients.filter((x) => x.status !== 'archived').map((x) => ({ value: x.id, label: `${x.lastName} ${x.firstName}`, description: x.code, leading: <Avatar first={x.firstName} last={x.lastName} size="xs" /> }))} />}</Field>
          <Callout>Dalla cartella puoi aggiornare l’odontogramma, proporre trattamenti e registrare procedure.</Callout>
        </div>
      </Modal>
    </div>
  )
}
