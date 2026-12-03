import { useMemo, useState } from 'react'
import { Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CircleDollarSign, Hourglass, Landmark, Percent, Receipt, TrendingUp } from 'lucide-react'
import type { ExpenseCategory } from '@/types'
import { useDB } from '@/store/db'
import { useInvoiceViews } from '@/hooks/data'
import { PageHeader } from '@/components/common/PageHeader'
import { DateRangePicker, presetRange, previousRange, type DateRangeValue } from '@/components/common/DateRange'
import { StatCard } from '@/components/common/StatCard'
import { axisProps, CHART, ChartTooltip, Legend } from '@/components/common/Chart'
import { Card, CardHeader } from '@/components/ui/Card'
import { Callout } from '@/components/ui/Feedback'
import { expenseCategory } from '@/lib/labels'
import { autoGranularity, buckets, financeSeries } from '@/services/analytics'
import { diffDays, toISODate } from '@/utils/date'
import { formatCompact, formatEUR, formatEUR0, formatPct, pctChange } from '@/utils/format'

export default function FinancePage() {
  const invoices = useInvoiceViews()
  const payments = useDB((s) => s.payments)
  const expenses = useDB((s) => s.expenses)
  const treatments = useDB((s) => s.treatments)
  const categories = useDB((s) => s.treatmentCategories)
  const [range, setRange] = useState<DateRangeValue>(() => presetRange('year'))
  const prev = previousRange(range)
  const today = toISODate(new Date())
  const earliest = useMemo(() => invoices.reduce((m, i) => (i.issueDate < m ? i.issueDate : m), today), [invoices, today])
  const hasHistory = prev.from >= earliest

  const kpi = (from: string, to: string) => {
    const inv = invoices.filter((i) => i.status === 'issued' && i.issueDate >= from && i.issueDate <= to)
    const revenue = inv.reduce((a, i) => a + i.totals.total - i.totals.stamp, 0)
    const collected = payments.filter((p) => p.date >= from && p.date <= to).reduce((a, p) => a + p.amount, 0)
    const spent = expenses.filter((e) => e.date >= from && e.date <= to).reduce((a, e) => a + e.amount, 0)
    return { revenue, collected, spent, net: revenue - spent, margin: revenue ? (revenue - spent) / revenue : 0, count: inv.length }
  }
  const cur = useMemo(() => kpi(range.from, range.to), [invoices, payments, expenses, range]) // eslint-disable-line react-hooks/exhaustive-deps
  const old = useMemo(() => kpi(prev.from, prev.to), [invoices, payments, expenses, prev.from, prev.to]) // eslint-disable-line react-hooks/exhaustive-deps

  const series = useMemo(() => financeSeries(buckets(autoGranularity(range.from, range.to), range.from, range.to), invoices, payments, expenses), [invoices, payments, expenses, range])
  const outstanding = invoices.filter((i) => i.balance > 0)
  const aging = [
    { l: 'Non scadute', f: (d: number) => d <= 0, c: CHART.teal },
    { l: '1–30 giorni', f: (d: number) => d > 0 && d <= 30, c: CHART.amber },
    { l: '31–90 giorni', f: (d: number) => d > 30 && d <= 90, c: '#ea580c' },
    { l: 'Oltre 90 giorni', f: (d: number) => d > 90, c: CHART.red },
  ].map((b) => { const list = outstanding.filter((i) => b.f(diffDays(today, i.dueDate))); return { ...b, n: list.length, v: list.reduce((a, i) => a + i.balance, 0) } })
  const outTotal = aging.reduce((a, b) => a + b.v, 0)

  const expByCat = (Object.keys(expenseCategory) as ExpenseCategory[]).map((c) => ({ name: expenseCategory[c].label, color: expenseCategory[c].color, value: Math.round(expenses.filter((e) => e.category === c && e.date >= range.from && e.date <= range.to).reduce((a, e) => a + e.amount, 0)) })).filter((x) => x.value > 0)

  const revByCat = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of invoices) {
      if (i.status !== 'issued' || i.issueDate < range.from || i.issueDate > range.to) continue
      for (const l of i.lines) {
        const cat = l.kind === 'treatment' ? treatments.find((t) => t.id === l.refId)?.categoryId : undefined
        const key = cat ?? (l.kind === 'product' ? '__prod' : '__other')
        m.set(key, (m.get(key) ?? 0) + l.qty * l.unitPrice * (1 - l.discountPct / 100))
      }
    }
    const total = [...m.values()].reduce((a, v) => a + v, 0) || 1
    return [...m.entries()].map(([k, v]) => ({ k, v, pct: v / total, name: k === '__prod' ? 'Prodotti' : k === '__other' ? 'Altro' : categories.find((c) => c.id === k)?.name ?? '—', color: categories.find((c) => c.id === k)?.color ?? CHART.slate })).sort((a, b) => b.v - a.v)
  }, [invoices, treatments, categories, range])

  return (
    <div>
      <PageHeader title="Situazione finanziaria" description="Andamento economico dello studio" actions={<DateRangePicker value={range} onChange={setRange} />} />
      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard icon={<Receipt />} label="Ricavi (fatturato)" value={formatEUR0(cur.revenue)} change={hasHistory ? pctChange(cur.revenue, old.revenue) : undefined} footnote={hasHistory ? undefined : "storico insufficiente per il confronto"} />
        <StatCard icon={<CircleDollarSign />} label="Incassi" value={formatEUR0(cur.collected)} change={hasHistory ? pctChange(cur.collected, old.collected) : undefined} footnote={hasHistory ? undefined : "storico insufficiente per il confronto"} />
        <StatCard icon={<Landmark />} label="Spese" value={formatEUR0(cur.spent)} change={hasHistory ? pctChange(cur.spent, old.spent) : undefined} footnote={hasHistory ? undefined : "storico insufficiente per il confronto"} invert />
        <StatCard icon={<TrendingUp />} label="Risultato" value={formatEUR0(cur.net)} change={hasHistory ? pctChange(cur.net, old.net) : undefined} footnote={hasHistory ? undefined : "storico insufficiente per il confronto"} />
        <StatCard icon={<Percent />} label="Margine" value={formatPct(cur.margin * 100)} footnote={hasHistory ? `prec. ${formatPct(old.margin * 100)}` : "nel periodo"} />
        <StatCard icon={<Hourglass />} label="Crediti aperti" value={formatEUR0(outTotal)} footnote={`${outstanding.length} fatture`} to="/billing?status=open" />
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Ricavi, incassi e spese" description="Importi al netto dell’imposta di bollo" />
          <div className="px-5 pt-1"><Legend items={[{ label: 'Ricavi', color: CHART.teal }, { label: 'Incassi', color: CHART.tealSoft }, { label: 'Spese', color: CHART.amber }, { label: 'Risultato', color: CHART.navy }]} /></div>
          <div className="h-[300px] px-2 pt-3 pb-3">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series} margin={{ left: 4, right: 12 }} barGap={2}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="label" {...axisProps} minTickGap={12} />
                <YAxis {...axisProps} width={56} tickFormatter={(v) => `€${formatCompact(v)}`} />
                <Tooltip content={<ChartTooltip currency />} cursor={{ fill: '#f1f5f9' }} />
                <Bar dataKey="revenue" name="Ricavi" fill={CHART.teal} radius={[3, 3, 0, 0]} maxBarSize={14} />
                <Bar dataKey="collected" name="Incassi" fill={CHART.tealSoft} radius={[3, 3, 0, 0]} maxBarSize={14} />
                <Bar dataKey="expenses" name="Spese" fill={CHART.amber} radius={[3, 3, 0, 0]} maxBarSize={14} />
                <Line dataKey="profit" name="Risultato" stroke={CHART.navy} strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="Spese per categoria" />
          <div className="flex flex-col items-center gap-4 px-5 pb-5 sm:flex-row xl:flex-col">
            <div className="h-40 w-40 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={expByCat} dataKey="value" nameKey="name" innerRadius={44} outerRadius={70} paddingAngle={2} stroke="none">{expByCat.map((e) => <Cell key={e.name} fill={e.color} />)}</Pie><Tooltip content={<ChartTooltip currency />} /></PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="w-full min-w-0 flex-1 space-y-1.5 text-[12.5px]">
              {expByCat.sort((a, b) => b.value - a.value).map((e) => <li key={e.name} className="flex items-center gap-2"><span className="size-2 shrink-0 rounded-full" style={{ background: e.color }} /><span className="flex-1 truncate text-muted">{e.name}</span><span className="tabular">{formatEUR0(e.value)}</span></li>)}
            </ul>
          </div>
        </Card>
        <Card>
          <CardHeader title="Anzianità crediti" description="Saldo aperto per giorni dalla scadenza" />
          <div className="space-y-3 px-5 pb-5">
            {aging.map((b) => (
              <div key={b.l}>
                <div className="flex justify-between text-[13px]"><span>{b.l} <span className="text-xs text-muted">· {b.n}</span></span><span className="font-medium tabular">{formatEUR(b.v)}</span></div>
                <div className="mt-1 h-2 rounded-full bg-line"><div className="h-full rounded-full" style={{ width: `${outTotal ? (b.v / outTotal) * 100 : 0}%`, background: b.c }} /></div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Ricavi per area clinica" description="Imponibile delle righe fattura nel periodo" />
          <div className="space-y-2.5 px-5 pb-5">
            {revByCat.length === 0 && <p className="text-[13px] text-muted">Nessuna fattura nel periodo.</p>}
            {revByCat.map((r) => (
              <div key={r.k} className="grid grid-cols-[140px_1fr_90px_48px] items-center gap-3 text-[13px] max-sm:grid-cols-[1fr_80px]">
                <span className="truncate">{r.name}</span>
                <div className="h-2 rounded-full bg-line max-sm:hidden"><div className="h-full rounded-full" style={{ width: `${r.pct * 100}%`, background: r.color }} /></div>
                <span className="text-right font-medium tabular">{formatEUR0(r.v)}</span>
                <span className="text-right text-xs text-muted tabular max-sm:hidden">{formatPct(r.pct * 100)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <Callout className="mt-5">Valori calcolati dai dati del gestionale (fatture interne, pagamenti e spese registrate). Non sostituiscono la contabilità ufficiale tenuta dal commercialista.</Callout>
    </div>
  )
}
