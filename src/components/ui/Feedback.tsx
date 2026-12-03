import type { ReactNode } from 'react'
import { Info, TriangleAlert, ShieldAlert } from 'lucide-react'
import { cn } from '@/utils/cn'

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-md', className)} aria-hidden />
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {icon && <div className="mb-3 grid size-11 place-items-center rounded-xl border border-line bg-canvas text-muted">{icon}</div>}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Callout({ tone = 'info', title, children, className }: { tone?: 'info' | 'warning' | 'danger'; title?: string; children: ReactNode; className?: string }) {
  const Icon = tone === 'info' ? Info : tone === 'warning' ? TriangleAlert : ShieldAlert
  const cls = {
    info: 'border-blue-200/80 bg-info-50 text-blue-900',
    warning: 'border-amber-200 bg-warning-50 text-amber-900',
    danger: 'border-red-200 bg-danger-50 text-red-900',
  }[tone]
  return (
    <div className={cn('flex gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] leading-relaxed', cls, className)} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  )
}
