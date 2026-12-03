import { useMyNotifications } from '@/hooks/data'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertTriangle, ArrowRight, Bell, CalendarCheck2, CalendarClock, CircleCheck, Clock, CreditCard, Euro, PackageX, RefreshCw, UserPlus, Users,
} from 'lucide-react'
import { useDB } from '@/store/db'
import { useCan, useCurrentUser } from '@/hooks/useAuth'
import { useInvoiceViews, usePatientMap, useStaffMap, useToday, useTreatmentMap, useVisibleAppointments, useVisiblePatients } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { DateRangePicker, presetRange, previousRange, type DateRangeValue } from '@/components/common/DateRange'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { AppointmentsChart, FinancialOverviewChart, PatientGrowthChart, RevenueChart, TreatmentMixChart } from './charts'
import { appointmentStatus, notificationCategory, paymentMethod, stockStatus } from '@/lib/labels'
import { fullName, stockFlags } from '@/services/derived'
import { inRange, sumBy } from '@/services/analytics'
import { syncSystemAlerts } from '@/services/admin'
import { setAppointmentStatus } from '@/services/clinic'
import { addDays, addMonths, startOfMonth, toISODate } from '@/utils/date'
import { formatDate, formatEUR, formatEUR0, formatNumber, formatTime, pctChange, relativeTime } from '@/utils/format'
import { cn } from '@/utils/cn'

function greeting() {
  const h = new Date().getHours()
  return h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera'
}

export default function DashboardPage() {
  const cu = useCurrentUser()!
  const can = useCan()
  const toast = useToast()
  const today = useToday()
  const [range, setRange] = useState<DateRangeValue>(() => presetRange('month'))
  const [refreshing, setRefreshing] = useState(false)
  const prev = previousRange(range)

  const patients = useVisiblePatients()
  const appts = useVisibleAppointments()
  const invoices = useInvoiceViews()
  const payments = useDB((s) => s.payments)
  const inventory = useDB((s) => s.inventory)
  const medicines = useDB((s) => s.medicines)
  const notifications = useMyNotifications()
  const audit = useDB((s) => s.audit)
  const users = useDB((s) => s.users)
  const warnDays = useDB((s) => s.settings.inventory.expiryWarningDays)
  const pMap = usePatientMap()
  const sMap = useStaffMap()
  const tMap = useTreatmentMap()
  const showFinance = can('billing.view')
  const showInventory = can('inventory.view')

  const stats = useMemo(() => {
    const activePatients = patients.filter((p) => p.status !== 'archived')
    const newIn = (f: string, t: string) => patients.filter((p) => p.registeredAt >= f && p.registeredAt <= t).length
    const sparkMonths = Array.from({ length: 8 }, (_, i) => {
      const m = addMonths(startOfMonth(new Date()), i - 7)
      const end = toISODate(addDays(addMonths(m, 1), -1))
      return { from: toISODate(m), to: end }
    })
    const todayAppts = appts.filter((a) => toISODate(new Date(a.start)) === today && a.status !== 'cancelled')
    const lastWeekSameDay = toISODate(addDays(new Date(), -7))
    const lwAppts = appts.filter((a) => toISODate(new Date(a.start)) === lastWeekSameDay && a.status !== 'cancelled').length
    const nowIso = new Date().toISOString()
    const pending = appts.filter((a) => (a.status === 'scheduled' || a.status === 'confirmed') && a.start >= nowIso)
    const completed = (f: string, t: string) => appts.filter((a) => a.status === 'completed' && inRange(a.start, f, t)).length
    const rev = (f: string, t: string) => sumBy(invoices.filter((i) => i.status === 'issued' && i.issueDate >= f && i.issueDate <= t), (i) => i.totals.total - i.totals.stamp)
    const open = invoices.filter((i) => i.balance > 0)
    const alerts = [
      ...inventory.filter((i) => !i.archived).map((i) => ({ kind: 'inv' as const, item: i, flags: stockFlags(i.quantity, i.minStock, i.expiry, warnDays, today) })),
      ...medicines.filter((m) => !m.archived).map((m) => ({ kind: 'med' as const, item: m, flags: stockFlags(m.quantity, m.minStock, m.expiry, warnDays, today) })),
    ].filter((a) => a.flags.length)
    return {
      totalPatients: activePatients.length,
      totalPrev: patients.filter((p) => p.registeredAt <= prev.to && p.status !== 'archived').length,
      totalSpark: sparkMonths.map((m) => patients.filter((p) => p.registeredAt <= m.to).length),
      newPatients: newIn(range.from, range.to),
      newPrev: newIn(prev.from, prev.to),
      newSpark: sparkMonths.map((m) => newIn(m.from, m.to)),
      todayAppts, lwAppts,
      pending, pendingUnconfirmed: pending.filter((a) => a.status === 'scheduled').length,
      completed: completed(range.from, range.to), completedPrev: completed(prev.from, prev.to),
      completedSpark: sparkMonths.map((m) => completed(m.from, m.to)),
      revenue: rev(range.from, range.to), revenuePrev: rev(prev.from, prev.to),
      revenueSpark: sparkMonths.map((m) => rev(m.from, m.to)),
      outstanding: sumBy(open, (i) => i.balance), openCount: open.length, overdue: open.filter((i) => i.effectiveStatus === 'overdue').length,
      alerts,
    }
  }, [patients, appts, invoices, inventory, medicines, range, prev.from, prev.to, today, warnDays])

  const refresh = async () => {
    setRefreshing(true)
    syncSystemAlerts()
    await new Promise((r) => setTimeout(r, 700))
    setRefreshing(false)
    toast.success('Dati aggiornati')
  }

  const todaySorted = [...stats.todayAppts].sort((a, b) => a.start.localeCompare(b.start))
  const upcoming = useMemo(() => {
    const tomorrow = toISODate(addDays(new Date(), 1))
    return appts.filter((a) => toISODate(new Date(a.start)) >= tomorrow && ['scheduled', 'confirmed'].includes(a.status)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 6)
  }, [appts])
  const recentPatients = [...patients].sort((a, b) => b.registeredAt.localeCompare(a.registeredAt)).slice(0, 5)
  const recentPayments = [...payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
  const latestNotifs = [...notifications].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5)
  const staffActivity = audit.slice(0, 7)
  const L = refreshing

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${cu.staff.title ? cu.staff.title + ' ' : ''}${cu.staff.lastName}`}
        description={stats.todayAppts.length ? `Oggi in agenda ${stats.todayAppts.length} appuntamenti, ${stats.todayAppts.filter((a) => a.status === 'completed').length} già completati.` : 'Nessun appuntamento in agenda oggi.'}
        actions={
          <>
            <DateRangePicker value={range} onChange={setRange} />
            <Button icon={<RefreshCw className={cn('size-4', refreshing && 'animate-spin')} />} onClick={refresh} disabled={refreshing}>Aggiorna</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard loading={L} label="Pazienti totali" icon={<Users />} value={formatNumber(stats.totalPatients)} change={pctChange(stats.totalPatients, stats.totalPrev)} spark={stats.totalSpark} to="/patients" />
        <StatCard loading={L} label="Nuovi pazienti" icon={<UserPlus />} value={formatNumber(stats.newPatients)} change={pctChange(stats.newPatients, stats.newPrev)} spark={stats.newSpark} to="/patients?sort=new" />
        <StatCard loading={L} label="Appuntamenti di oggi" icon={<CalendarCheck2 />} value={stats.todayAppts.length} change={pctChange(stats.todayAppts.length, stats.lwAppts)} compareLabel="vs stesso giorno sett. scorsa" to="/calendar" />
        <StatCard loading={L} label="Appuntamenti in programma" icon={<CalendarClock />} value={stats.pending.length} footnote={`${stats.pendingUnconfirmed} da confermare`} to="/appointments?status=scheduled" />
        <StatCard loading={L} label="Appuntamenti completati" icon={<CircleCheck />} value={formatNumber(stats.completed)} change={pctChange(stats.completed, stats.completedPrev)} spark={stats.completedSpark} to="/appointments?status=completed" />
        {showFinance && <StatCard loading={L} label="Ricavi del periodo" icon={<Euro />} value={formatEUR0(stats.revenue)} change={pctChange(stats.revenue, stats.revenuePrev)} spark={stats.revenueSpark} to="/finance" />}
        {showFinance && <StatCard loading={L} label="Pagamenti da incassare" icon={<CreditCard />} value={formatEUR0(stats.outstanding)} footnote={`${stats.openCount} fatture aperte · ${stats.overdue} scadute`} to="/billing?status=open" />}
        {showInventory && <StatCard loading={L} label="Avvisi magazzino" icon={<PackageX />} value={stats.alerts.length} footnote={`${stats.alerts.filter((a) => a.flags.includes('out') || a.flags.includes('expired')).length} critici`} to="/inventory?status=alerts" />}
      </div>

      {/* Grafici */}
      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        {showFinance ? <div className="xl:col-span-2"><RevenueChart loading={L} /></div> : <div className="xl:col-span-2"><AppointmentsChart appts={appts} from={range.from} to={range.to} loading={L} /></div>}
        <TreatmentMixChart appts={appts} from={range.from} to={range.to} loading={L} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {showFinance && <AppointmentsChart appts={appts} from={range.from} to={range.to} loading={L} />}
        <PatientGrowthChart patients={patients} appts={appts} loading={L} />
        {!showFinance && <TodaySchedule items={todaySorted} loading={L} />}
      </div>
      {can('finance.view') && <div className="mt-4"><FinancialOverviewChart loading={L} /></div>}

      {/* Widget operativi */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {showFinance && <div className="xl:col-span-2"><TodaySchedule items={todaySorted} loading={L} /></div>}
        <Card>
          <CardHeader title="Prossimi appuntamenti" actions={<Link to="/appointments" className="text-xs font-medium text-teal-700 hover:underline">Tutti</Link>} />
          {upcoming.length === 0 ? <EmptyState title="Nessun appuntamento in programma" /> : (
            <ul className="divide-y divide-line">
              {upcoming.map((a) => {
                const p = pMap.get(a.patientId)
                return (
                  <li key={a.id}>
                    <Link to={`/appointments?open=${a.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-canvas">
                      <div className="w-12 shrink-0 text-center leading-tight">
                        <p className="text-[11px] text-muted uppercase">{new Date(a.start).toLocaleDateString('it-IT', { weekday: 'short' })}</p>
                        <p className="text-sm font-semibold tabular">{new Date(a.start).getDate()}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium">{fullName(p)}</p>
                        <p className="truncate text-xs text-muted">{formatTime(a.start)} · {tMap.get(a.treatmentId ?? '')?.name ?? '—'}</p>
                      </div>
                      <StatusBadge def={appointmentStatus[a.status]} />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Pazienti registrati di recente" actions={<Link to="/patients" className="text-xs font-medium text-teal-700 hover:underline">Anagrafica</Link>} />
          <ul className="divide-y divide-line">
            {recentPatients.map((p) => (
              <li key={p.id}>
                <Link to={`/patients/${p.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-canvas">
                  <Avatar first={p.firstName} last={p.lastName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{fullName(p)}</p>
                    <p className="text-xs text-muted">{p.code}</p>
                  </div>
                  <span className="text-xs text-muted">{formatDate(p.registeredAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        {showFinance && (
          <Card>
            <CardHeader title="Ultimi incassi" actions={<Link to="/payments" className="text-xs font-medium text-teal-700 hover:underline">Pagamenti</Link>} />
            <ul className="divide-y divide-line">
              {recentPayments.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="grid size-8 place-items-center rounded-lg bg-success-50 text-success"><Euro className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{fullName(pMap.get(p.patientId))}</p>
                    <p className="text-xs text-muted">{paymentMethod[p.method]} · {formatDate(p.date)}</p>
                  </div>
                  <span className="text-[13px] font-semibold tabular">{formatEUR(p.amount)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {showInventory && (
          <Card>
            <CardHeader title="Scorte e scadenze" actions={<Link to="/inventory?status=alerts" className="text-xs font-medium text-teal-700 hover:underline">Magazzino</Link>} />
            {stats.alerts.length === 0 ? <EmptyState title="Nessun avviso" description="Tutte le scorte sono sopra il minimo." /> : (
              <ul className="divide-y divide-line">
                {stats.alerts.slice(0, 6).map(({ kind, item, flags }) => (
                  <li key={item.id}>
                    <Link to={kind === 'inv' ? `/inventory?open=${item.id}` : '/medicines'} className="flex items-center gap-3 px-5 py-2.5 hover:bg-canvas">
                      <AlertTriangle className={cn('size-4 shrink-0', flags.includes('out') || flags.includes('expired') ? 'text-danger' : 'text-warning')} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium">{item.name}</p>
                        <p className="text-xs text-muted">{item.quantity} {item.unit} · min. {item.minStock}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">{flags.map((f) => <StatusBadge key={f} def={stockStatus[f]} />)}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {can('audit.view') && (
          <Card>
            <CardHeader title="Attività del personale" actions={<Link to="/audit" className="text-xs font-medium text-teal-700 hover:underline">Registro</Link>} />
            <ul className="divide-y divide-line">
              {staffActivity.map((e) => {
                const u = users.find((x) => x.id === e.userId)
                const s = u ? sMap.get(u.staffId) : undefined
                return (
                  <li key={e.id} className="flex items-start gap-3 px-5 py-2.5">
                    {s ? <Avatar first={s.firstName} last={s.lastName} color={s.color} size="xs" className="mt-0.5" /> : <span className="size-6" />}
                    <div className="min-w-0 flex-1 text-[13px]">
                      <p className="truncate"><span className="font-medium">{s ? `${s.firstName} ${s.lastName}` : 'Sistema'}</span> <span className="text-muted">· {e.action}</span></p>
                      <p className="truncate text-xs text-muted">{e.module}{e.recordLabel ? ` · ${e.recordLabel}` : ''}</p>
                    </div>
                    <span className="shrink-0 text-[11px] text-subtle">{relativeTime(e.at)}</span>
                  </li>
                )
              })}
            </ul>
          </Card>
        )}

        <Card>
          <CardHeader title="Notifiche" icon={<Bell className="size-4" />} actions={<Link to="/notifications" className="text-xs font-medium text-teal-700 hover:underline">Tutte</Link>} />
          {latestNotifs.length === 0 ? <EmptyState title="Nessuna notifica" /> : (
            <ul className="divide-y divide-line">
              {latestNotifs.map((n) => (
                <li key={n.id}>
                  <Link to={n.link ?? '/notifications'} className="flex items-start gap-3 px-5 py-2.5 hover:bg-canvas">
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-line-strong' : 'bg-teal')} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium">{n.title}</p>
                      <p className="truncate text-xs text-muted">{n.body}</p>
                    </div>
                    <Badge tone={notificationCategory[n.category].tone} className="shrink-0">{relativeTime(n.at)}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

function TodaySchedule({ items, loading }: { items: ReturnType<typeof useVisibleAppointments>; loading?: boolean }) {
  const pMap = usePatientMap()
  const sMap = useStaffMap()
  const tMap = useTreatmentMap()
  const can = useCan()
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const nowIso = new Date().toISOString()

  const act = async (id: string, status: Parameters<typeof setAppointmentStatus>[1], msg: string) => {
    setBusy(id)
    try {
      await setAppointmentStatus(id, status)
      toast.success(msg)
    } catch (e) {
      toast.fromError(e)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card className="h-full">
      <CardHeader title="Agenda di oggi" description={`${items.length} appuntamenti`} actions={<Link to="/calendar"><Button size="sm" icon={<ArrowRight className="size-3.5" />}>Apri agenda</Button></Link>} />
      {loading ? (
        <div className="space-y-2 p-5">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={<CalendarCheck2 className="size-5" />} title="Nessun appuntamento oggi" description="Lo studio è chiuso oppure l’agenda è libera." />
      ) : (
        <ul className="scroll-thin max-h-[420px] divide-y divide-line overflow-y-auto">
          {items.map((a) => {
            const p = pMap.get(a.patientId)
            const d = sMap.get(a.dentistId)
            const now = a.start <= nowIso && a.end > nowIso
            return (
              <motion.li key={a.id} layout className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3', now && 'bg-teal-50/50')}>
                <div className="w-14 shrink-0">
                  <p className="text-sm font-semibold tabular">{formatTime(a.start)}</p>
                  <p className="text-[11px] text-muted tabular">{formatTime(a.end)}</p>
                </div>
                <span className="h-9 w-[3px] shrink-0 rounded-full" style={{ background: d?.color }} aria-hidden />
                <Link to={`/appointments?open=${a.id}`} className="min-w-0 flex-1 basis-40">
                  <p className="truncate text-[13px] font-medium hover:underline">{fullName(p)}</p>
                  <p className="truncate text-xs text-muted">{tMap.get(a.treatmentId ?? '')?.name ?? '—'} · {fullName(d, true)}</p>
                </Link>
                <div className="flex items-center gap-2">
                  {now && <Badge tone="teal"><Clock className="size-3" /> Ora</Badge>}
                  <StatusBadge def={appointmentStatus[a.status]} />
                  {can('appointments.manage') && (a.status === 'scheduled' || a.status === 'confirmed') && (
                    <Button size="sm" loading={busy === a.id} onClick={() => act(a.id, 'checked_in', `${fullName(p)} è in sala d’attesa`)}>Arrivato</Button>
                  )}
                  {can('appointments.manage') && a.status === 'checked_in' && (
                    <Button size="sm" variant="teal" loading={busy === a.id} onClick={() => act(a.id, 'in_progress', 'Visita iniziata')}>Inizia</Button>
                  )}
                  {can('appointments.manage') && a.status === 'in_progress' && (
                    <Button size="sm" variant="primary" loading={busy === a.id} onClick={() => act(a.id, 'completed', 'Appuntamento completato')}>Completa</Button>
                  )}
                </div>
              </motion.li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
