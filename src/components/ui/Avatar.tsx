import { cn } from '@/utils/cn'
import { initials } from '@/utils/format'

const PALETTE = ['#123047', '#2a9d8f', '#7c3aed', '#d97706', '#0891b2', '#db2777', '#475569', '#16a34a', '#2563eb', '#be123c']

function colorFor(seed: string) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0
  return PALETTE[Math.abs(h) % PALETTE.length]
}

export function Avatar({ first, last, color, size = 'md', className }: { first: string; last?: string; color?: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const s = { xs: 'size-6 text-[10px]', sm: 'size-7 text-[11px]', md: 'size-9 text-xs', lg: 'size-12 text-sm', xl: 'size-16 text-lg' }[size]
  const bg = color ?? colorFor(first + (last ?? ''))
  return (
    <span
      className={cn('inline-grid shrink-0 place-items-center rounded-full font-semibold text-white select-none', s, className)}
      style={{ background: `linear-gradient(140deg, ${bg}, ${bg}d9)` }}
      aria-hidden
    >
      {initials(first, last)}
    </span>
  )
}
