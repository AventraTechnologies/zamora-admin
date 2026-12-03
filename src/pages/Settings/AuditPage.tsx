import { useMemo, useState } from 'react'
import { createColumnHelper } from '@tanstack/react-table'
import { Download, ScrollText } from 'lucide-react'
import type { AuditEntry } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { DateRangePicker, presetRange, type DateRangeValue } from '@/components/common/DateRange'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Callout, EmptyState } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { fullName } from '@/services/derived'
import { audit } from '@/services/context'
import { toISODate } from '@/utils/date'
import { formatDateTime } from '@/utils/format'
import { exportCSV } from '@/utils/csv'

type Row = AuditEntry & { userName: string; staffId?: string }
const col = createColumnHelper<Row>()

export default function AuditPage() {
  const can = useCan()
  const toast = useToast()
  const entries = useDB((s) => s.audit)
  const users = useDB((s) => s.users)
  const staff = useDB((s) => s.staff)
  const [range, setRange] = useState<DateRangeValue>(() => presetRange('30d'))
  const [q, setQ] = useState('')
  const [mod, setMod] = useState('all')
  const [user, setUser] = useState('all')
  const modules = useMemo(() => [...new Set(entries.map((e) => e.module))].sort(), [entries])
  const nameOf = (uidv: string) => { const u = users.find((x) => x.id === uidv); return { name: fullName(staff.find((s) => s.id === u?.staffId)) || 'Sistema', staffId: u?.staffId } }

  const rows = useMemo<Row[]>(() => {
    const t = q.trim().toLowerCase()
    return entries
      .filter((e) => { const d = toISODate(new Date(e.at)); return d >= range.from && d <= range.to && (mod === 'all' || e.module === mod) && (user === 'all' || e.userId === user) })
      .map((e) => { const n = nameOf(e.userId); return { ...e, userName: n.name, staffId: n.staffId } })
      .filter((r) => !t || `${r.action} ${r.recordLabel ?? ''} ${r.details ?? ''} ${r.userName}`.toLowerCase().includes(t))
  }, [entries, range, mod, user, q, users, staff]) // eslint-disable-line react-hooks/exhaustive-deps

  const columns = useMemo(() => [
    col.accessor('at', { header: 'Data e ora', cell: (c) => <span className="whitespace-nowrap tabular">{formatDateTime(c.getValue())}</span> }),
    col.accessor('userName', { header: 'Utente', cell: ({ row: { original: r } }) => { const s = staff.find((x) => x.id === r.staffId); return <span className="flex items-center gap-2 whitespace-nowrap">{s && <Avatar first={s.firstName} last={s.lastName} color={s.color} size="xs" />}{r.userName}</span> } }),
    col.accessor('module', { header: 'Modulo', cell: (c) => <Badge>{c.getValue()}</Badge> }),
    col.accessor('action', { header: 'Azione', cell: (c) => <span className="font-medium text-ink">{c.getValue()}</span> }),
    col.accessor('recordLabel', { header: 'Elemento', cell: (c) => <span className="block max-w-[220px] truncate">{c.getValue() ?? '—'}</span> }),
    col.accessor('details', { header: 'Dettagli', enableSorting: false, cell: (c) => <span className="block max-w-[280px] truncate text-muted" title={c.getValue()}>{c.getValue() ?? ''}</span> }),
  ], [staff])

  const doExport = () => {
    exportCSV(`registro_attivita_${range.from}_${range.to}`, [
      { header: 'Data e ora', value: (r: Row) => formatDateTime(r.at) }, { header: 'Utente', value: (r: Row) => r.userName }, { header: 'Modulo', value: (r: Row) => r.module },
      { header: 'Azione', value: (r: Row) => r.action }, { header: 'Elemento', value: (r: Row) => r.recordLabel }, { header: 'Dettagli', value: (r: Row) => r.details },
    ], rows)
    audit({ action: 'Esportazione registro attività', module: 'Sistema', details: `${rows.length} voci` })
    toast.success('Registro esportato')
  }

  return (
    <div>
      <PageHeader title="Registro attività" description="Chi ha fatto cosa e quando · le voci non sono modificabili" actions={can('data.export') && <Button icon={<Download className="size-4" />} onClick={doExport} disabled={!rows.length}>Esporta CSV</Button>} />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <DateRangePicker value={range} onChange={setRange} />
          <SearchInput value={q} onChange={setQ} placeholder="Cerca azione, elemento, dettagli…" />
          <FilterSelect label="Modulo" value={mod} onChange={setMod} options={[{ value: 'all', label: 'Tutti i moduli' }, ...modules.map((m) => ({ value: m, label: m }))]} />
          <FilterSelect label="Utente" value={user} onChange={setUser} options={[{ value: 'all', label: 'Tutti gli utenti' }, ...users.map((u) => ({ value: u.id, label: nameOf(u.id).name }))]} />
          <span className="ml-auto text-xs text-muted">{rows.length} voci</span>
        </div>
        <DataTable data={rows} columns={columns} resetKey={`${range.from}|${range.to}|${q}|${mod}|${user}`} initialSort={[{ id: 'at', desc: true }]} minWidth={1000} pageSize={25}
          mobileCard={(r) => <div><div className="flex items-center justify-between gap-2"><p className="truncate font-medium">{r.action}</p><Badge>{r.module}</Badge></div><p className="truncate text-[13px]">{r.recordLabel}</p><p className="text-xs text-muted">{formatDateTime(r.at)} · {r.userName}</p></div>}
          empty={<EmptyState icon={<ScrollText className="size-5" />} title="Nessuna attività nel periodo" />} />
      </Card>
      <Callout className="mt-4">Accessi alle cartelle cliniche, esportazioni, modifiche ai permessi e operazioni economiche vengono registrati automaticamente. In produzione il registro va conservato lato server in modo non alterabile.</Callout>
    </div>
  )
}
