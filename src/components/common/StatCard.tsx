import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { TrendingDown, TrendingUp, Minus } from 'lucide-react'
import { cn } from '@/utils/cn'
import { formatPct } from '@/utils/format'
import { Card } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Feedback'

export function Sparkline({ data, color = '#2a9d8f', height = 32, width = 96 }: { data: number[]; color?: string; height?: number; width?: number }) {
  if (data.length < 2) return null
  const max = Math.max(...data), min = Math.min(...data)
  const span = max - min || 1
  const pts = data.map((v, i) => [(i / (data.length - 1)) * width, height - 3 - ((v - min) / span) * (height - 6)])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const gid = `sg${color.replace('#', '')}`
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible" aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${width},${height} L0,${height} Z`} fill={`url(#${gid})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.5" fill={color} />
    </svg>
  )
}

type Props = {
  label: string
  value: ReactNode
  icon: ReactNode
  change?: number
  /** true se un aumento è negativo (es. insoluti) */
  invert?: boolean
  compareLabel?: string
  spark?: number[]
  sparkColor?: string
  to?: string
  loading?: boolean
  footnote?: ReactNode
}

export function StatCard({ label, value, icon, change, invert, compareLabel = 'vs periodo prec.', spark, sparkColor, to, loading, footnote }: Props) {
  const neutral = change == null || Math.abs(change) < 0.05
  const good = !neutral && (invert ? change! < 0 : change! > 0)
  const Trend = neutral ? Minus : change! > 0 ? TrendingUp : TrendingDown
  const body = (
    <Card className={cn('group relative h-full overflow-hidden p-4 transition-all', to && 'hover:border-line-strong hover:shadow-pop')}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        <span className="grid size-8 place-items-center rounded-lg bg-primary-50 text-primary [&_svg]:size-4">{icon}</span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-24" />
      ) : (
        <div className="mt-2 flex items-end justify-between gap-2">
          <p className="font-display text-[26px] leading-none font-bold tracking-tight text-ink tabular">{value}</p>
          {spark && <Sparkline data={spark} color={sparkColor ?? (good || neutral ? '#2a9d8f' : '#dc2626')} />}
        </div>
      )}
      <div className="mt-3 flex items-center gap-1.5 text-xs">
        {change != null && (
          <span className={cn('inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium tabular', neutral ? 'bg-slate-100 text-muted' : good ? 'bg-success-50 text-green-700' : 'bg-danger-50 text-red-700')}>
            <Trend className="size-3" aria-hidden />
            {change > 0 ? '+' : ''}{formatPct(change)}
          </span>
        )}
        <span className="truncate text-muted">{footnote ?? (change != null ? compareLabel : '')}</span>
      </div>
    </Card>
  )
  return to ? <Link to={to} className="block rounded-xl focus-visible:outline-2">{body}</Link> : body
}
