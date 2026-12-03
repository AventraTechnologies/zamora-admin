import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { createColumnHelper } from '@tanstack/react-table'
import { BadgeCheck, CheckCircle2, ClipboardList, Download, PlayCircle, Layers, Pencil, Plus, Stethoscope, Trash2 } from 'lucide-react'
import type { PlanItem, PlanStatus, Treatment, TreatmentCategory } from '@/types'
import { useDB } from '@/store/db'
import { useCan } from '@/hooks/useAuth'
import { usePatientMap, useStaffMap, useTreatmentMap, useVisiblePatientIdSet } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { FilterSelect, SearchInput } from '@/components/common/SearchInput'
import { StatCard } from '@/components/common/StatCard'
import { Card } from '@/components/ui/Card'
import { Button, IconButton } from '@/components/ui/Button'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Feedback'
import { Tabs } from '@/components/ui/Tabs'
import { Modal, SlideOver } from '@/components/ui/Overlay'
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/Form'
import { useConfirm } from '@/components/ui/Confirm'
import { useToast } from '@/components/ui/Toast'
import { planStatus } from '@/lib/labels'
import { deleteCategory, saveCategory, saveTreatment } from '@/services/clinic'
import { fullName } from '@/services/derived'
import { audit } from '@/services/context'
import { formatDate, formatEUR } from '@/utils/format'
import { exportCSV } from '@/utils/csv'
import { toISODate } from '@/utils/date'

type Tab = 'catalog' | 'categories' | 'plans'
const tcol = createColumnHelper<Treatment & { categoryName: string; usage: number }>()
const pcol = createColumnHelper<PlanItem & { patientName: string; treatmentName: string; dentistName: string }>()

const CATEGORY_COLORS = ['#2A9D8F', '#123047', '#7C3AED', '#0EA5E9', '#F59E0B', '#DC2626', '#16A34A', '#DB2777', '#64748B']

export default function TreatmentsPage() {
  const [params, setParams] = useSearchParams()
  const can = useCan()
  const tab = (params.get('tab') as Tab) || 'catalog'
  const setTab = (t: Tab) => { params.set('tab', t); setParams(params, { replace: true }) }
  const tabs = [
    { id: 'catalog' as const, label: 'Listino', icon: <Stethoscope /> },
    { id: 'categories' as const, label: 'Categorie', icon: <Layers /> },
    { id: 'plans' as const, label: 'Piani di cura', icon: <ClipboardList />, hidden: !can('clinical.view') },
  ]
  return (
    <div>
      <PageHeader title="Trattamenti" description="Listino prestazioni, categorie e piani di cura dei pazienti" />
      <Tabs tabs={tabs} value={tabs.find((t) => t.id === tab && !t.hidden) ? tab : 'catalog'} onChange={setTab} className="mb-5" layoutId="treat-tabs" />
      {tab === 'categories' ? <CategoriesTab /> : tab === 'plans' && can('clinical.view') ? <PlansTab /> : <CatalogTab initialQ={params.get('q') ?? ''} />}
    </div>
  )
}

/* ───────────── Listino ───────────── */
function CatalogTab({ initialQ }: { initialQ: string }) {
  const can = useCan()
  const toast = useToast()
  const treatments = useDB((s) => s.treatments)
  const categories = useDB((s) => s.treatmentCategories)
  const appts = useDB((s) => s.appointments)
  const [q, setQ] = useState(initialQ)
  const [cat, setCat] = useState('all')
  const [status, setStatus] = useState('active')
  const [edit, setEdit] = useState<Treatment | 'new' | null>(null)
  useEffect(() => setQ(initialQ), [initialQ])

  const usage = useMemo(() => {
    const m = new Map<string, number>()
    const since = new Date(); since.setFullYear(since.getFullYear() - 1)
    const sinceIso = since.toISOString()
    for (const a of appts) if (a.treatmentId && a.status === 'completed' && a.start >= sinceIso) m.set(a.treatmentId, (m.get(a.treatmentId) ?? 0) + 1)
    return m
  }, [appts])

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return treatments
      .filter((x) => (cat === 'all' || x.categoryId === cat) && (status === 'all' || (status === 'active') === x.active))
      .map((x) => ({ ...x, categoryName: categories.find((c) => c.id === x.categoryId)?.name ?? '—', usage: usage.get(x.id) ?? 0 }))
      .filter((x) => !t || `${x.code} ${x.name} ${x.description} ${x.categoryName}`.toLowerCase().includes(t))
  }, [treatments, categories, usage, q, cat, status])

  const columns = useMemo(() => [
    tcol.accessor('code', { header: 'Codice', cell: (c) => <span className="font-mono text-xs whitespace-nowrap text-muted">{c.getValue()}</span> }),
    tcol.accessor('name', { header: 'Trattamento', cell: ({ row: { original: t } }) => <div className="max-w-[340px]"><p className="font-medium text-ink">{t.name}</p><p className="truncate text-xs text-muted">{t.description}</p></div> }),
    tcol.accessor('categoryName', { header: 'Categoria', cell: ({ row: { original: t } }) => <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className="size-2 rounded-full" style={{ background: categories.find((c) => c.id === t.categoryId)?.color }} />{t.categoryName}</span> }),
    tcol.accessor('duration', { header: 'Durata', meta: { align: 'right' }, cell: (c) => <span className="tabular">{c.getValue()} min</span> }),
    tcol.accessor('price', { header: 'Prezzo', meta: { align: 'right' }, cell: (c) => <span className="font-medium tabular">{formatEUR(c.getValue())}</span> }),
    tcol.accessor('usage', { header: 'Eseguiti (12 mesi)', meta: { align: 'right' }, cell: (c) => <span className="tabular">{c.getValue()}</span> }),
    tcol.accessor('active', { header: 'Stato', cell: (c) => <Badge tone={c.getValue() ? 'success' : 'neutral'}>{c.getValue() ? 'Attivo' : 'Disattivato'}</Badge> }),
    tcol.display({
      id: 'actions', header: '',
      cell: ({ row: { original: t } }) => can('treatments.manage') ? <IconButton size="sm" label={`Modifica ${t.name}`} onClick={(e) => { e.stopPropagation(); setEdit(t) }}><Pencil className="size-4" /></IconButton> : null,
    }),
  ], [categories, can])

  const doExport = () => {
    exportCSV(`listino_${toISODate(new Date())}`, [
      { header: 'Codice', value: (r: (typeof rows)[number]) => r.code },
      { header: 'Trattamento', value: (r: (typeof rows)[number]) => r.name },
      { header: 'Categoria', value: (r: (typeof rows)[number]) => r.categoryName },
      { header: 'Durata (min)', value: (r: (typeof rows)[number]) => r.duration },
      { header: 'Prezzo', value: (r: (typeof rows)[number]) => r.price.toFixed(2).replace('.', ',') },
      { header: 'Attivo', value: (r: (typeof rows)[number]) => (r.active ? 'Sì' : 'No') },
    ], rows)
    audit({ action: 'Esportazione CSV', module: 'Trattamenti', details: `${rows.length} trattamenti` })
    toast.success('Listino esportato')
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <SearchInput value={q} onChange={setQ} placeholder="Cerca trattamento o codice…" />
        <FilterSelect label="Categoria" value={cat} onChange={setCat} options={[{ value: 'all', label: 'Tutte le categorie' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
        <FilterSelect label="Stato" value={status} onChange={setStatus} options={[{ value: 'active', label: 'Attivi' }, { value: 'inactive', label: 'Disattivati' }, { value: 'all', label: 'Tutti' }]} />
        <div className="ml-auto flex gap-2">
          {can('data.export') && <Button size="sm" icon={<Download className="size-3.5" />} onClick={doExport}>Esporta</Button>}
          {can('treatments.manage') && <Button size="sm" variant="primary" icon={<Plus className="size-3.5" />} onClick={() => setEdit('new')}>Nuovo trattamento</Button>}
        </div>
      </div>
      <DataTable
        data={rows} columns={columns} resetKey={`${q}|${cat}|${status}`} initialSort={[{ id: 'categoryName', desc: false }]} minWidth={900}
        onRowClick={can('treatments.manage') ? (t) => setEdit(t) : undefined}
        mobileCard={(t) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{t.name}</p><p className="text-xs text-muted">{t.categoryName} · {t.duration} min</p></div><span className="font-semibold tabular">{formatEUR(t.price)}</span></div>}
        empty={<EmptyState title="Nessun trattamento" description="Nessun trattamento corrisponde ai filtri." />}
      />
      <TreatmentForm treatment={edit} onClose={() => setEdit(null)} />
    </Card>
  )
}

function TreatmentForm({ treatment, onClose }: { treatment: Treatment | 'new' | null; onClose: () => void }) {
  const toast = useToast()
  const categories = useDB((s) => s.treatmentCategories)
  const [f, setF] = useState({ name: '', categoryId: '', description: '', duration: 30, price: 0, active: true })
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!treatment) return
    setErr({})
    setF(treatment === 'new' ? { name: '', categoryId: categories.find((c) => c.active)?.id ?? '', description: '', duration: 30, price: 0, active: true } : { name: treatment.name, categoryId: treatment.categoryId, description: treatment.description, duration: treatment.duration, price: treatment.price, active: treatment.active })
  }, [treatment]) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Inserisci il nome del trattamento'
    if (!f.categoryId) e.categoryId = 'Seleziona una categoria'
    if (!(f.duration > 0)) e.duration = 'Durata maggiore di zero'
    if (!(f.price >= 0)) e.price = 'Prezzo non valido'
    setErr(e)
    if (Object.keys(e).length) return
    setBusy(true)
    try { await saveTreatment({ ...f, id: treatment !== 'new' ? treatment?.id : undefined }); toast.success(treatment === 'new' ? 'Trattamento aggiunto al listino' : 'Trattamento aggiornato', f.name); onClose() } catch (x) { toast.fromError(x) } finally { setBusy(false) }
  }
  return (
    <SlideOver open={!!treatment} onClose={onClose} title={treatment === 'new' ? 'Nuovo trattamento' : 'Modifica trattamento'} description={treatment && treatment !== 'new' ? treatment.code : 'Aggiungi una prestazione al listino'}
      footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>{treatment === 'new' ? 'Aggiungi al listino' : 'Salva modifiche'}</Button></>}>
      <div className="space-y-4">
        <Field label="Nome" required error={err.name}>{(p) => <Input {...p} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
        <Field label="Categoria" required error={err.categoryId}>{(p) => <Select {...p} value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}><option value="">Seleziona…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.active ? '' : ' (disattivata)'}</option>)}</Select>}</Field>
        <Field label="Descrizione">{(p) => <Textarea {...p} rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />}</Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Durata (minuti)" required error={err.duration}>{(p) => <Input {...p} type="number" min={5} step={5} value={f.duration} onChange={(e) => setF({ ...f, duration: Number(e.target.value) })} />}</Field>
          <Field label="Prezzo (€, IVA esclusa)" required error={err.price} hint="Le prestazioni sanitarie sono di norma esenti IVA">{(p) => <Input {...p} type="number" min={0} step={5} value={f.price} onChange={(e) => setF({ ...f, price: Number(e.target.value) })} />}</Field>
        </div>
        <Switch label="Trattamento attivo" description="I trattamenti disattivati non sono proposti in agenda e nei piani di cura." checked={f.active} onChange={(v) => setF({ ...f, active: v })} />
      </div>
    </SlideOver>
  )
}

/* ───────────── Categorie ───────────── */
function CategoriesTab() {
  const can = useCan()
  const toast = useToast()
  const confirm = useConfirm()
  const categories = useDB((s) => s.treatmentCategories)
  const treatments = useDB((s) => s.treatments)
  const [edit, setEdit] = useState<TreatmentCategory | 'new' | null>(null)
  const [f, setF] = useState({ name: '', color: CATEGORY_COLORS[0], active: true })
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (edit) setF(edit === 'new' ? { name: '', color: CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length], active: true } : { name: edit.name, color: edit.color, active: edit.active }) }, [edit]) // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    if (!f.name.trim()) return toast.error('Inserisci il nome della categoria')
    setBusy(true)
    try { await saveCategory({ ...f, id: edit !== 'new' ? edit?.id : undefined }); toast.success('Categoria salvata'); setEdit(null) } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  const toggle = async (c: TreatmentCategory) => { try { await saveCategory({ ...c, active: !c.active }); toast.success(c.active ? 'Categoria disattivata' : 'Categoria attivata') } catch (e) { toast.fromError(e) } }
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <p className="text-[13px] text-muted">{categories.length} categorie</p>
        {can('treatments.manage') && <Button size="sm" variant="primary" icon={<Plus className="size-3.5" />} onClick={() => setEdit('new')}>Nuova categoria</Button>}
      </div>
      <ul className="divide-y divide-line">
        {categories.map((c) => {
          const n = treatments.filter((t) => t.categoryId === c.id).length
          return (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
              <span className="size-3 rounded-full" style={{ background: c.color }} />
              <div className="min-w-0 flex-1"><p className="font-medium">{c.name}</p><p className="text-xs text-muted">{n} trattamenti</p></div>
              {!c.active && <Badge>Disattivata</Badge>}
              {can('treatments.manage') && (
                <div className="flex items-center gap-1">
                  <Switch label={`Attiva ${c.name}`} hideLabel checked={c.active} onChange={() => toggle(c)} />
                  <IconButton size="sm" label={`Modifica ${c.name}`} onClick={() => setEdit(c)}><Pencil className="size-4" /></IconButton>
                  <IconButton size="sm" label={`Elimina ${c.name}`} onClick={async () => {
                    if (n > 0) return toast.error('Categoria in uso', `Contiene ${n} trattamenti: spostali in un’altra categoria o disattivala.`)
                    const r = await confirm({ title: `Eliminare “${c.name}”?`, description: 'La categoria non contiene trattamenti.', confirmLabel: 'Elimina categoria' })
                    if (r.ok) { try { await deleteCategory(c.id); toast.success('Categoria eliminata') } catch (e) { toast.fromError(e) } }
                  }}><Trash2 className="size-4" /></IconButton>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Nuova categoria' : 'Modifica categoria'} size="sm"
        footer={<><Button onClick={() => setEdit(null)}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>Salva categoria</Button></>}>
        <div className="space-y-4">
          <Field label="Nome" required>{(p) => <Input {...p} data-autofocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium">Colore</legend>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLORS.map((col) => (
                <button key={col} type="button" aria-label={`Colore ${col}`} aria-pressed={f.color === col} onClick={() => setF({ ...f, color: col })}
                  className="size-7 rounded-full ring-offset-2 aria-pressed:ring-2 aria-pressed:ring-ink" style={{ background: col }} />
              ))}
            </div>
          </fieldset>
          <Switch label="Categoria attiva" checked={f.active} onChange={(v) => setF({ ...f, active: v })} />
        </div>
      </Modal>
    </Card>
  )
}

/* ───────────── Piani di cura (tutti i pazienti visibili) ───────────── */
function PlansTab() {
  const items = useDB((s) => s.planItems)
  const visible = useVisiblePatientIdSet()
  const pMap = usePatientMap()
  const tMap = useTreatmentMap()
  const sMap = useStaffMap()
  const [status, setStatus] = useState<'open' | PlanStatus | 'all'>('open')
  const [q, setQ] = useState('')
  const mine = useMemo(() => items.filter((i) => visible.has(i.patientId)), [items, visible])
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase()
    return mine
      .filter((i) => status === 'all' || (status === 'open' ? ['proposed', 'awaiting_approval', 'approved', 'in_progress'].includes(i.status) : i.status === status))
      .map((i) => ({ ...i, patientName: fullName(pMap.get(i.patientId)), treatmentName: tMap.get(i.treatmentId)?.name ?? '—', dentistName: fullName(sMap.get(i.dentistId), true) }))
      .filter((r) => !t || `${r.patientName} ${r.treatmentName}`.toLowerCase().includes(t))
  }, [mine, status, q, pMap, tMap, sMap])
  const sum = (s: PlanStatus[]) => mine.filter((i) => s.includes(i.status)).reduce((a, i) => a + i.estimatedCost, 0)
  const count = (s: PlanStatus[]) => mine.filter((i) => s.includes(i.status)).length
  const columns = useMemo(() => [
    pcol.accessor('patientName', { header: 'Paziente', cell: ({ row: { original: r } }) => <Link to={`/patients/${r.patientId}?tab=plans`} onClick={(e) => e.stopPropagation()} className="font-medium text-ink hover:underline">{r.patientName}</Link> }),
    pcol.accessor('treatmentName', { header: 'Trattamento', cell: ({ row: { original: r } }) => <span>{r.treatmentName}{r.tooth ? <span className="text-muted"> · el. {r.tooth}</span> : ''}</span> }),
    pcol.accessor('dentistName', { header: 'Medico', cell: (c) => <span className="whitespace-nowrap">{c.getValue()}</span> }),
    pcol.accessor('estimatedCost', { header: 'Preventivo', meta: { align: 'right' }, cell: (c) => <span className="tabular">{formatEUR(c.getValue())}</span> }),
    pcol.accessor('updatedAt', { header: 'Aggiornato', cell: (c) => <span className="tabular text-muted">{formatDate(c.getValue())}</span> }),
    pcol.accessor('status', { header: 'Stato', cell: (c) => <StatusBadge def={planStatus[c.getValue()]} /> }),
  ], [])
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<ClipboardList />} label="Proposti" value={String(count(['proposed', 'awaiting_approval']))} footnote={`Valore ${formatEUR(sum(['proposed', 'awaiting_approval']))}`} />
        <StatCard icon={<CheckCircle2 />} label="Approvati" value={String(count(['approved']))} footnote={`Valore ${formatEUR(sum(['approved']))}`} />
        <StatCard icon={<PlayCircle />} label="In corso" value={String(count(['in_progress']))} footnote={`Valore ${formatEUR(sum(['in_progress']))}`} />
        <StatCard icon={<BadgeCheck />} label="Completati" value={String(count(['completed']))} footnote={`Valore ${formatEUR(sum(['completed']))}`} />
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <SearchInput value={q} onChange={setQ} placeholder="Cerca paziente o trattamento…" />
          <FilterSelect label="Stato" value={status} onChange={(v) => setStatus(v as typeof status)} options={[{ value: 'open', label: 'Da eseguire' }, { value: 'all', label: 'Tutti' }, ...(Object.keys(planStatus) as PlanStatus[]).map((s) => ({ value: s, label: planStatus[s].label }))]} />
          <p className="ml-auto text-xs text-muted">Il completamento richiede sempre la registrazione della procedura eseguita, dalla scheda del paziente.</p>
        </div>
        <DataTable data={rows} columns={columns} resetKey={`${status}|${q}`} initialSort={[{ id: 'updatedAt', desc: true }]} minWidth={820}
          mobileCard={(r) => <div className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="truncate font-medium">{r.patientName}</p><p className="truncate text-xs text-muted">{r.treatmentName}</p></div><StatusBadge def={planStatus[r.status]} /></div>}
          empty={<EmptyState icon={<ClipboardList className="size-5" />} title="Nessun piano di cura" />} />
      </Card>
    </div>
  )
}
