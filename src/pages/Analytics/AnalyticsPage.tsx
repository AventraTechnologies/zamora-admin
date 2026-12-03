import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CalendarCheck2, CalendarX2, Gauge, UserPlus, UserX, Wallet } from 'lucide-react'
import { useDB } from '@/store/db'
import { useDentists, useInvoiceViews, useVisibleAppointments } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DateRangePicker, presetRange, previousRange, type DateRangeValue } from '@/components/common/DateRange'
import { StatCard } from '@/components/common/StatCard'
import { axisProps, CHART, ChartTooltip } from '@/components/common/Chart'
import { Card, CardHeader } from '@/components/ui/Card'
import { AppointmentsChart, TreatmentMixChart } from '@/pages/Dashboard/charts'
import { dentistAvailability, fullName } from '@/services/derived'
import { addDays, ageFrom, parseDate, toISODate, WEEKDAYS_SHORT } from '@/utils/date'
import { formatEUR, formatEUR0, formatNumber, formatPct, pctChange } from '@/utils/format'

const localDay = (iso: string) => toISODate(new Date(iso))

export default function AnalyticsPage() {
  const appts = useVisibleAppointments()
  const patients = useDB((s) => s.patients)
  const leaves = useDB((s) => s.leaves)
  const holidays = useDB((s) => s.holidays)
  const invoices = useInvoiceViews()
  const dentists = useDentists()
  const [range, setRange] = useState<DateRangeValue>(() => presetRange('90d'))
  const prev = previousRange(range)
  const earliest = useMemo(() => appts.reduce((m, a) => (a.start < m ? a.start : m), new Date().toISOString()).slice(0, 10), [appts])
  const hasHistory = prev.from >= earliest

  const stats = (from: string, to: string) => {
    const list = appts.filter((a) => { const d = localDay(a.start); return d >= from && d <= to && a.start <= new Date().toISOString() })
    const done = list.filter((a) => a.status === 'completed').length
    const ns = list.filter((a) => a.status === 'no_show').length
    const canc = list.filter((a) => a.status === 'cancelled').length
    const newP = patients.filter((p) => p.registeredAt >= from && p.registeredAt <= to).length
    const rev = invoices.filter((i) => i.status === 'issued' && i.issueDate >= from && i.issueDate <= to)
    const revenue = rev.reduce((a, i) => a + i.totals.total - i.totals.stamp, 0)
    const payers = new Set(rev.map((i) => i.patientId)).size
    return { total: list.length, done, ns, canc, newP, revenue, perPatient: payers ? revenue / payers : 0, completion: list.length ? (done / list.length) * 100 : 0, noShowRate: list.length ? (ns / list.length) * 100 : 0, cancRate: list.length ? (canc / list.length) * 100 : 0 }
  }
  const cur = useMemo(() => stats(range.from, range.to), [appts, patients, invoices, range]) // eslint-disable-line react-hooks/exhaustive-deps
  const old = useMemo(() => stats(prev.from, prev.to), [appts, patients, invoices, prev.from, prev.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const ch = (a: number, b: number) => (hasHistory ? pctChange(a, b) : undefined)

  // Prestazioni per medico, incluso tasso di occupazione della poltrona
  const perDentist = useMemo(() => {
    const to = range.to < toISODate(new Date()) ? range.to : toISODate(new Date())
    return dentists.map((d) => {
      const list = appts.filter((a) => a.dentistId === d.id && localDay(a.start) >= range.from && localDay(a.start) <= to)
      const booked = list.filter((a) => !['cancelled', 'no_show'].includes(a.status)).reduce((s, a) => s + (new Date(a.end).getTime() - new Date(a.start).getTime()) / 60000, 0)
      let avail = 0
      for (let day = parseDate(range.from); toISODate(day) <= to; day = addDays(day, 1)) {
        const av = dentistAvailability(d, toISODate(day), leaves, holidays)
        if (av.working) avail += av.shifts.reduce((s, x) => s + (Number(x.end.slice(0, 2)) * 60 + Number(x.end.slice(3)) - Number(x.start.slice(0, 2)) * 60 - Number(x.start.slice(3))), 0)
      }
      const ids = new Set(list.map((a) => a.id))
      const revenue = invoices.filter((i) => i.status === 'issued' && i.appointmentId && ids.has(i.appointmentId)).reduce((s, i) => s + i.totals.taxable, 0)
      return { d, total: list.length, done: list.filter((a) => a.status === 'completed').length, ns: list.filter((a) => a.status === 'no_show').length, util: avail ? Math.min(100, (booked / avail) * 100) : 0, revenue, patients: new Set(list.map((a) => a.patientId)).size }
    }).sort((a, b) => b.revenue - a.revenue)
  }, [dentists, appts, invoices, leaves, holidays, range])
  const avgUtil = perDentist.length ? perDentist.reduce((s, r) => s + r.util, 0) / perDentist.length : 0

  // Mappa di calore giorno × ora
  const heat = useMemo(() => {
    const days = [1, 2, 3, 4, 5, 6]
    const hours = Array.from({ length: 11 }, (_, i) => 8 + i)
    const m = new Map<string, number>()
    for (const a of appts) {
      const d = localDay(a.start)
      if (d < range.from || d > range.to || a.status === 'cancelled') continue
      const dt = new Date(a.start)
      const k = `${dt.getDay()}-${dt.getHours()}`
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    const max = Math.max(1, ...m.values())
    return { days, hours, m, max }
  }, [appts, range])

  const ages = useMemo(() => {
    const groups = [{ l: '0–12', a: 0, b: 12 }, { l: '13–17', a: 13, b: 17 }, { l: '18–34', a: 18, b: 34 }, { l: '35–49', a: 35, b: 49 }, { l: '50–64', a: 50, b: 64 }, { l: '65+', a: 65, b: 200 }]
    const active = patients.filter((p) => p.status !== 'archived')
    return groups.map((g) => ({ label: g.l, F: active.filter((p) => p.gender === 'F' && ageFrom(p.dob) >= g.a && ageFrom(p.dob) <= g.b).length, M: active.filter((p) => p.gender !== 'F' && ageFrom(p.dob) >= g.a && ageFrom(p.dob) <= g.b).length }))
  }, [patients])

  return (
    <div>
      <PageHeader title="Statistiche" description="Andamento clinico e operativo dello studio" actions={<DateRangePicker value={range} onChange={setRange} />} />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard icon={<CalendarCheck2 />} label="Appuntamenti completati" value={formatNumber(cur.done)} change={ch(cur.done, old.done)} footnote={hasHistory ? undefined : `${formatPct(cur.completion)} del totale`} />
        <StatCard icon={<UserX />} label="Tasso di mancata presentazione" value={formatPct(cur.noShowRate)} change={ch(cur.noShowRate, old.noShowRate)} invert footnote={hasHistory ? undefined : `${cur.ns} appuntamenti`} />
        <StatCard icon={<CalendarX2 />} label="Tasso di annullamento" value={formatPct(cur.cancRate)} change={ch(cur.cancRate, old.cancRate)} invert footnote={hasHistory ? undefined : `${cur.canc} appuntamenti`} />
        <StatCard icon={<UserPlus />} label="Nuovi pazienti" value={formatNumber(cur.newP)} change={ch(cur.newP, old.newP)} footnote={hasHistory ? undefined : 'nel periodo'} />
        <StatCard icon={<Wallet />} label="Ricavo medio per paziente" value={formatEUR0(cur.perPatient)} change={ch(cur.perPatient, old.perPatient)} footnote={hasHistory ? undefined : 'pazienti fatturati'} />
        <StatCard icon={<Gauge />} label="Occupazione poltrone" value={formatPct(avgUtil)} footnote="ore prenotate / ore in turno" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <AppointmentsChart appts={appts} from={range.from} to={range.to} />
        <TreatmentMixChart appts={appts} from={range.from} to={range.to} />
        <Card className="xl:col-span-2">
          <CardHeader title="Prestazioni per medico" description="Periodo selezionato, fino a oggi" />
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[760px] text-[13px]">
              <thead><tr className="border-b border-line bg-canvas/70 text-left text-[11.5px] tracking-wide text-muted uppercase"><th className="px-5 py-2.5">Medico</th><th className="px-3 py-2.5 text-right">Appuntamenti</th><th className="px-3 py-2.5 text-right">Completati</th><th className="px-3 py-2.5 text-right">Non presentati</th><th className="px-3 py-2.5 text-right">Pazienti</th><th className="px-3 py-2.5">Occupazione</th><th className="px-5 py-2.5 text-right">Fatturato</th></tr></thead>
              <tbody>
                {perDentist.map((r) => (
                  <tr key={r.d.id} className="border-b border-line last:border-0">
                    <td className="px-5 py-2.5"><span className="flex items-center gap-2 font-medium whitespace-nowrap"><span className="size-2 rounded-full" style={{ background: r.d.color }} />{fullName(r.d, true)}</span></td>
                    <td className="px-3 py-2.5 text-right tabular">{r.total}</td>
                    <td className="px-3 py-2.5 text-right tabular">{r.done}</td>
                    <td className="px-3 py-2.5 text-right tabular">{r.ns}</td>
                    <td className="px-3 py-2.5 text-right tabular">{r.patients}</td>
                    <td className="px-3 py-2.5"><div className="flex items-center gap-2"><div className="h-1.5 w-24 rounded-full bg-line"><div className="h-full rounded-full bg-teal" style={{ width: `${r.util}%` }} /></div><span className="text-xs tabular">{formatPct(r.util, 0)}</span></div></td>
                    <td className="px-5 py-2.5 text-right font-medium tabular">{formatEUR(r.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="Fasce orarie più richieste" description="Appuntamenti per giorno e ora di inizio" />
          <div className="scroll-thin overflow-x-auto px-5 pb-5">
            <table className="w-full min-w-[440px] border-separate border-spacing-1 text-[11px]">
              <thead><tr><th />{heat.hours.map((h) => <th key={h} className="font-normal text-muted tabular">{h}</th>)}</tr></thead>
              <tbody>
                {heat.days.map((d) => (
                  <tr key={d}>
                    <th className="pr-1 text-left font-normal text-muted">{WEEKDAYS_SHORT[d]}</th>
                    {heat.hours.map((h) => { const v = heat.m.get(`${d}-${h}`) ?? 0; return <td key={h} title={`${WEEKDAYS_SHORT[d]} ${h}:00 · ${v} appuntamenti`} className="h-7 rounded text-center tabular" style={{ background: v ? `rgba(42,157,143,${0.12 + (v / heat.max) * 0.88})` : '#f1f5f9', color: v / heat.max > 0.55 ? '#fff' : '#475569' }}>{v || ''}</td> })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="Pazienti per fascia d’età" description="Pazienti non archiviati" />
          <div className="h-[250px] px-2 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ages} margin={{ left: 0, right: 12 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="label" {...axisProps} />
                <YAxis {...axisProps} width={32} allowDecimals={false} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
                <Bar dataKey="F" name="Donne" stackId="a" fill={CHART.teal} />
                <Bar dataKey="M" name="Uomini" stackId="a" fill={CHART.navy} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  )
}
