import type { ReactNode } from 'react'
import type { LabelDef, Tone } from '@/lib/labels'
import { cn } from '@/utils/cn'

export const toneClasses: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-600 ring-slate-200',
  info: 'bg-info-50 text-blue-700 ring-blue-200/70',
  success: 'bg-success-50 text-green-700 ring-green-200/70',
  warning: 'bg-warning-50 text-warning-700 ring-amber-200/80',
  danger: 'bg-danger-50 text-red-700 ring-red-200/70',
  teal: 'bg-teal-50 text-teal-700 ring-teal-100',
  primary: 'bg-primary-50 text-primary ring-primary-100',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200/70',
}
export const toneDot: Record<Tone, string> = {
  neutral: 'bg-slate-400', info: 'bg-blue-500', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', teal: 'bg-teal', primary: 'bg-primary', violet: 'bg-violet-500',
}

export function Badge({ tone = 'neutral', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap ring-1 ring-inset', toneClasses[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', toneDot[tone])} aria-hidden />}
      {children}
    </span>
  )
}

export function StatusBadge({ def, className }: { def: LabelDef; className?: string }) {
  return <Badge tone={def.tone} dot className={className}>{def.label}</Badge>
}
