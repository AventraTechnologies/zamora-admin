import type { ReactNode } from 'react'
import { formatEUR, formatNumber } from '@/utils/format'

/** Palette grafici coerente con il design system */
export const CHART = {
  navy: '#123047',
  teal: '#2a9d8f',
  tealSoft: '#8fd0c6',
  amber: '#f59e0b',
  red: '#dc2626',
  green: '#16a34a',
  slate: '#94a3b8',
  violet: '#7c3aed',
  blue: '#2563eb',
  grid: '#eef2f6',
  axis: '#94a3b8',
}
export const SERIES = ['#123047', '#2a9d8f', '#f59e0b', '#7c3aed', '#2563eb', '#db2777', '#0891b2', '#d97706', '#64748b']

export const axisProps = {
  tick: { fill: CHART.axis, fontSize: 11 },
  axisLine: false,
  tickLine: false,
} as const

type TooltipPayload = { name?: string; value?: number; color?: string; dataKey?: string; payload?: Record<string, unknown> }

export function ChartTooltip({ active, payload, label, currency, labelFormatter }: { active?: boolean; payload?: TooltipPayload[]; label?: ReactNode; currency?: boolean; labelFormatter?: (l: unknown) => ReactNode }) {
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-[150px] rounded-lg border border-line bg-white px-3 py-2.5 text-xs shadow-pop">
      {label != null && <p className="mb-1.5 font-semibold text-ink">{labelFormatter ? labelFormatter(label) : label}</p>}
      <div className="space-y-1">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="size-2 rounded-full" style={{ background: p.color }} />
              {p.name}
            </span>
            <span className="font-medium text-ink tabular">{currency ? formatEUR(p.value ?? 0) : formatNumber(p.value ?? 0)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Legend({ items }: { items: { label: string; color: string; value?: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-sm" style={{ background: i.color }} />
          {i.label}
          {i.value != null && <span className="font-medium text-ink tabular">{i.value}</span>}
        </span>
      ))}
    </div>
  )
}
