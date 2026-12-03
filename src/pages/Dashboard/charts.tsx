import { useMemo, useState } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { useDB } from '@/store/db'
import { useInvoiceViews, useTreatmentMap } from '@/hooks/data'
import { addDays, addMonths, startOfMonth, toISODate } from '@/utils/date'
import { formatCompact, formatEUR0, formatNumber } from '@/utils/format'
import { appointmentSeries, buckets, financeSeries, patientSeries, treatmentDistribution, autoGranularity, type Granularity } from '@/services/analytics'
import { Card, CardHeader } from '@/components/ui/Card'
import { Segmented } from '@/components/ui/Tabs'
import { EmptyState } from '@/components/ui/Feedback'
import { axisProps, CHART, ChartTooltip, Legend } from '@/components/common/Chart'
import type { Appointment, Patient } from '@/types'

const GRAN: { value: Granularity; label: string }[] = [
  { value: 'day', label: 'Giorno' },
  { value: 'week', label: 'Settimana' },
  { value: 'month', label: 'Mese' },
  { value: 'year', label: 'Anno' },
]

function rangeFor(g: Granularity) {
  const now = new Date()
  if (g === 'day') return { from: toISODate(addDays(now, -29)), to: toISODate(now) }
  if (g === 'week') return { from: toISODate(addDays(now, -7 * 11)), to: toISODate(now) }
  if (g === 'month') return { from: toISODate(addMonths(startOfMonth(now), -11)), to: toISODate(now) }
  return { from: '2000-01-01', to: toISODate(now) }
}

export function RevenueChart({ loading }: { loading?: boolean }) {
  const [g, setG] = useState<Granularity>('month')
  const invoices = useInvoiceViews()
  const payments = useDB((s) => s.payments)
  const expenses = useDB((s) => s.expenses)
  const data = useMemo(() => {
    let { from, to } = rangeFor(g)
    if (g === 'year') from = invoices.reduce((m, i) => (i.issueDate < m ? i.issueDate : m), to)
    return financeSeries(buckets(g, from, to), invoices, payments, expenses)
  }, [g, invoices, payments, expenses])
  const total = data.reduce((s, r) => s + r.revenue, 0)
  const collected = data.reduce((s, r) => s + r.collected, 0)
  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Andamento ricavi"
        description={`${formatEUR0(total)} fatturati · ${formatEUR0(collected)} incassati nel periodo`}
        actions={<Segmented size="sm" options={GRAN} value={g} onChange={setG} />}
      />
      <div className="h-[280px] px-2 pt-4 pb-2">
        {loading ? <div className="skeleton mx-3 h-full rounded-lg" /> : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ left: 4, right: 12, top: 4 }}>
              <defs>
                <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={CHART.teal} stopOpacity={0.28} /><stop offset="1" stopColor={CHART.teal} stopOpacity={0} /></linearGradient>
                <linearGradient id="gCol" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={CHART.navy} stopOpacity={0.12} /><stop offset="1" stopColor={CHART.navy} stopOpacity={0} /></linearGradient>
              </defs>
              <CartesianGrid stroke={CHART.grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} minTickGap={16} />
              <YAxis {...axisProps} width={52} tickFormatter={(v) => `€${formatCompact(v)}`} />
              <Tooltip content={<ChartTooltip currency />} cursor={{ stroke: CHART.slate, strokeDasharray: 3 }} />
              <Area type="monotone" dataKey="revenue" name="Fatturato" stroke={CHART.teal} strokeWidth={2} fill="url(#gRev)" />
              <Area type="monotone" dataKey="collected" name="Incassato" stroke={CHART.navy} strokeWidth={1.75} fill="url(#gCol)" strokeDasharray="4 3" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="px-5 pb-4"><Legend items={[{ label: 'Fatturato', color: CHART.teal }, { label: 'Incassato', color: CHART.navy }]} /></div>
    </Card>
  )
}

export function AppointmentsChart({ appts, from, to, loading }: { appts: Appointment[]; from: string; to: string; loading?: boolean }) {
  const data = useMemo(() => appointmentSeries(buckets(autoGranularity(from, to), from, to), appts), [appts, from, to])
  const totals = data.reduce((t, r) => ({ c: t.c + r.completed, x: t.x + r.cancelled, p: t.p + r.pending, n: t.n + r.no_show }), { c: 0, x: 0, p: 0, n: 0 })
  return (
    <Card>
      <CardHeader title="Appuntamenti" description="Esito degli appuntamenti nel periodo" />
      <div className="h-[240px] px-2 pt-4">
        {loading ? <div className="skeleton mx-3 h-full rounded-lg" /> : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: 0, right: 12 }} barCategoryGap="22%">
              <CartesianGrid stroke={CHART.grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} minTickGap={12} />
              <YAxis {...axisProps} width={32} allowDecimals={false} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
              <Bar dataKey="completed" name="Completati" stackId="a" fill={CHART.teal} />
              <Bar dataKey="pending" name="In programma" stackId="a" fill={CHART.navy} />
              <Bar dataKey="cancelled" name="Annullati" stackId="a" fill={CHART.slate} />
              <Bar dataKey="no_show" name="Non presentati" stackId="a" fill={CHART.red} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="px-5 py-4">
        <Legend items={[
          { label: 'Completati', color: CHART.teal, value: totals.c }, { label: 'In programma', color: CHART.navy, value: totals.p },
          { label: 'Annullati', color: CHART.slate, value: totals.x }, { label: 'Non presentati', color: CHART.red, value: totals.n },
        ]} />
      </div>
    </Card>
  )
}

export function PatientGrowthChart({ patients, appts, loading }: { patients: Patient[]; appts: Appointment[]; loading?: boolean }) {
  const data = useMemo(() => {
    const now = new Date()
    return patientSeries(buckets('month', toISODate(addMonths(startOfMonth(now), -11)), toISODate(now)), patients, appts)
  }, [patients, appts])
  return (
    <Card>
      <CardHeader title="Crescita pazienti" description="Ultimi 12 mesi" />
      <div className="h-[240px] px-2 pt-4">
        {loading ? <div className="skeleton mx-3 h-full rounded-lg" /> : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ left: 0, right: 4 }}>
              <CartesianGrid stroke={CHART.grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} minTickGap={8} />
              <YAxis yAxisId="l" {...axisProps} width={32} allowDecimals={false} />
              <YAxis yAxisId="r" orientation="right" {...axisProps} width={36} />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f1f5f9' }} />
              <Bar yAxisId="l" dataKey="new" name="Nuovi" fill={CHART.teal} radius={[3, 3, 0, 0]} barSize={10} />
              <Bar yAxisId="l" dataKey="returning" name="Di ritorno" fill={CHART.tealSoft} radius={[3, 3, 0, 0]} barSize={10} />
              <Line yAxisId="r" dataKey="total" name="Totale registrati" stroke={CHART.navy} strokeWidth={2} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="px-5 py-4"><Legend items={[{ label: 'Nuovi', color: CHART.teal }, { label: 'Di ritorno', color: CHART.tealSoft }, { label: 'Totale registrati', color: CHART.navy }]} /></div>
    </Card>
  )
}

export function TreatmentMixChart({ appts, from, to, loading }: { appts: Appointment[]; from: string; to: string; loading?: boolean }) {
  const tMap = useTreatmentMap()
  const categories = useDB((s) => s.treatmentCategories)
  const { top, cats } = useMemo(() => treatmentDistribution(appts, tMap, categories, from, to), [appts, tMap, categories, from, to])
  const total = cats.reduce((s, c) => s + c.count, 0)
  return (
    <Card className="flex flex-col">
      <CardHeader title="Trattamenti eseguiti" description="Distribuzione per categoria nel periodo" />
      {loading ? <div className="p-5"><div className="skeleton h-56 rounded-lg" /></div> : total === 0 ? (
        <EmptyState title="Nessun trattamento completato" description="Nel periodo selezionato non risultano prestazioni completate." />
      ) : (
        <div className="flex flex-1 flex-col gap-4 p-5">
          <div className="relative mx-auto h-[170px] w-[170px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={cats} dataKey="count" nameKey="name" innerRadius={56} outerRadius={80} paddingAngle={2} stroke="none">
                  {cats.map((c) => <Cell key={c.id} fill={c.color} />)}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div><p className="font-display text-2xl font-bold tabular">{formatNumber(total)}</p><p className="text-[11px] text-muted">prestazioni</p></div>
            </div>
          </div>
          <ul className="space-y-1.5 text-[13px]">
            {cats.slice(0, 6).map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <span className="size-2.5 rounded-sm" style={{ background: c.color }} />
                <span className="flex-1 truncate text-muted">{c.name}</span>
                <span className="font-medium tabular">{Math.round((c.count / total) * 100)}%</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-line pt-3">
            <p className="mb-2 text-[11px] font-semibold tracking-wide text-subtle uppercase">Più frequenti</p>
            {top.slice(0, 3).map((t, i) => (
              <div key={t.id} className="flex items-center justify-between py-1 text-[13px]">
                <span className="truncate"><span className="mr-2 text-subtle tabular">{i + 1}.</span>{t.name}</span>
                <span className="text-muted tabular">{t.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

export function FinancialOverviewChart({ loading }: { loading?: boolean }) {
  const invoices = useInvoiceViews()
  const payments = useDB((s) => s.payments)
  const expenses = useDB((s) => s.expenses)
  const data = useMemo(() => {
    const now = new Date()
    return financeSeries(buckets('month', toISODate(addMonths(startOfMonth(now), -11)), toISODate(now)), invoices, payments, expenses)
  }, [invoices, payments, expenses])
  const t = data.reduce((a, r) => ({ rev: a.rev + r.revenue, exp: a.exp + r.expenses, out: a.out + r.outstanding }), { rev: 0, exp: 0, out: 0 })
  return (
    <Card>
      <CardHeader title="Situazione economica" description="Ricavi, spese e utile negli ultimi 12 mesi" />
      <div className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
        {[
          { l: 'Ricavi', v: t.rev, c: CHART.teal },
          { l: 'Spese', v: t.exp, c: CHART.amber },
          { l: 'Utile', v: t.rev - t.exp, c: CHART.navy },
          { l: 'Da incassare', v: t.out, c: CHART.red },
        ].map((k) => (
          <div key={k.l} className="bg-white px-5 py-3">
            <p className="flex items-center gap-1.5 text-xs text-muted"><span className="size-2 rounded-sm" style={{ background: k.c }} />{k.l}</p>
            <p className="mt-0.5 font-display text-lg font-bold tabular">{formatEUR0(k.v)}</p>
          </div>
        ))}
      </div>
      <div className="h-[260px] px-2 pt-4 pb-3">
        {loading ? <div className="skeleton mx-3 h-full rounded-lg" /> : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ left: 4, right: 12 }} barGap={2}>
              <CartesianGrid stroke={CHART.grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis {...axisProps} width={52} tickFormatter={(v) => `€${formatCompact(v)}`} />
              <Tooltip content={<ChartTooltip currency />} cursor={{ fill: '#f1f5f9' }} />
              <Bar dataKey="revenue" name="Ricavi" fill={CHART.teal} radius={[3, 3, 0, 0]} barSize={12} />
              <Bar dataKey="expenses" name="Spese" fill={CHART.amber} radius={[3, 3, 0, 0]} barSize={12} />
              <Line dataKey="profit" name="Utile" stroke={CHART.navy} strokeWidth={2} dot={{ r: 2.5 }} />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  )
}

