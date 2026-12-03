import { useMemo } from 'react'
import type { PlanItem, ToothCondition, ToothRecord } from '@/types'
import { toothCondition } from '@/lib/labels'
import { currentTeeth } from '@/services/derived'
import { cn } from '@/utils/cn'

export const PERMANENT = {
  upper: [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28],
  lower: [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38],
}
export const PRIMARY = {
  upper: [55, 54, 53, 52, 51, 61, 62, 63, 64, 65],
  lower: [85, 84, 83, 82, 81, 71, 72, 73, 74, 75],
}

type Kind = 'incisor' | 'canine' | 'premolar' | 'molar'
export function toothKind(n: number): Kind {
  const q = Math.floor(n / 10), p = n % 10
  const primary = q >= 5
  if (p <= 2) return 'incisor'
  if (p === 3) return 'canine'
  if (primary) return 'molar'
  return p <= 5 ? 'premolar' : 'molar'
}

export function toothName(n: number) {
  const q = Math.floor(n / 10)
  const arch = [1, 2, 5, 6].includes(q) ? 'superiore' : 'inferiore'
  const side = [1, 4, 5, 8].includes(q) ? 'destro' : 'sinistro'
  const k = toothKind(n)
  const p = n % 10
  const label = k === 'incisor' ? (p === 1 ? 'Incisivo centrale' : 'Incisivo laterale') : k === 'canine' ? 'Canino' : k === 'premolar' ? (p === 4 ? 'Primo premolare' : 'Secondo premolare') : q >= 5 ? (p === 4 ? 'Primo molare deciduo' : 'Secondo molare deciduo') : p === 6 ? 'Primo molare' : p === 7 ? 'Secondo molare' : 'Terzo molare (dente del giudizio)'
  return `${label} ${arch} ${side}`
}

const WIDTH: Record<Kind, number> = { incisor: 30, canine: 32, premolar: 34, molar: 42 }

/** Disegno di un dente: corona + radici; le arcate superiori hanno le radici verso l'alto */
function ToothShape({ n, condition, upper }: { n: number; condition: ToothCondition; upper: boolean }) {
  const kind = toothKind(n)
  const w = WIDTH[kind]
  const H = 64
  const c = toothCondition[condition]
  const missing = condition === 'missing'
  const crownH = 26
  const crownY = upper ? H - crownH - 2 : 2
  const rootTop = upper ? 4 : crownY + crownH - 2
  const rootBottom = upper ? crownY + 2 : H - 4
  const roots = kind === 'molar' ? (upper ? 3 : 2) : kind === 'premolar' && n % 10 === 4 && upper ? 2 : 1
  const rootPaths: string[] = []
  const pad = 5
  const span = w - pad * 2
  for (let i = 0; i < roots; i++) {
    const cx = pad + (span / (roots + 1)) * (i + 1) + (roots === 1 ? 0 : 0)
    const rw = roots === 1 ? span * 0.42 : span / (roots + 1) * 0.8
    if (upper) rootPaths.push(`M${cx - rw / 2},${rootBottom} Q${cx - rw / 3},${rootTop + 8} ${cx},${rootTop} Q${cx + rw / 3},${rootTop + 8} ${cx + rw / 2},${rootBottom} Z`)
    else rootPaths.push(`M${cx - rw / 2},${rootTop} Q${cx - rw / 3},${rootBottom - 8} ${cx},${rootBottom} Q${cx + rw / 3},${rootBottom - 8} ${cx + rw / 2},${rootTop} Z`)
  }
  const stroke = missing ? '#cbd5e1' : condition === 'healthy' ? '#94a3b8' : c.color
  const rootFill = condition === 'root_canal' ? '#ede9fe' : '#f8fafc'
  const r = kind === 'molar' ? 7 : kind === 'premolar' ? 8 : 9
  return (
    <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden className="block">
      {condition === 'implant' ? (
        <g stroke="#0e7490" strokeWidth="1.4">
          <rect x={w / 2 - 4} y={upper ? 6 : crownY + crownH} width="8" height={upper ? crownY - 6 : H - crownY - crownH - 6} fill="#cffafe" rx="2" />
          {Array.from({ length: 5 }).map((_, i) => {
            const y = upper ? 9 + i * ((crownY - 12) / 5) : crownY + crownH + 4 + i * ((H - crownY - crownH - 10) / 5)
            return <line key={i} x1={w / 2 - 6} x2={w / 2 + 6} y1={y} y2={y + 2} />
          })}
        </g>
      ) : (
        rootPaths.map((d, i) => <path key={i} d={d} fill={missing ? 'none' : rootFill} stroke={stroke} strokeWidth="1.2" strokeDasharray={missing ? '3 2' : undefined} />)
      )}
      {condition === 'root_canal' && rootPaths.length > 0 && (
        <line x1={w / 2} x2={w / 2} y1={upper ? rootTop + 4 : rootTop + 2} y2={upper ? rootBottom - 2 : rootBottom - 4} stroke="#7c3aed" strokeWidth="2" strokeLinecap="round" />
      )}
      <rect
        x={2} y={crownY} width={w - 4} height={crownH} rx={r}
        fill={missing ? 'none' : c.fill} stroke={stroke} strokeWidth={condition === 'healthy' ? 1.3 : 1.8}
        strokeDasharray={missing ? '3 2' : undefined}
      />
      {condition === 'caries' && <circle cx={w / 2 + 3} cy={crownY + crownH / 2 - 2} r="4" fill="#7f1d1d" opacity="0.85" />}
      {condition === 'filled' && <rect x={w / 2 - 6} y={crownY + crownH / 2 - 5} width="12" height="10" rx="3" fill="#3b82f6" opacity="0.75" />}
      {condition === 'crown' && <rect x={4} y={crownY + 2} width={w - 8} height={crownH - 4} rx={r - 2} fill="none" stroke="#b45309" strokeWidth="1.5" strokeDasharray="2 2" />}
      {condition === 'bridge' && <line x1={0} x2={w} y1={crownY + crownH / 2} y2={crownY + crownH / 2} stroke="#a16207" strokeWidth="3" />}
      {(condition === 'missing' || condition === 'extraction_required') && (
        <g stroke={condition === 'missing' ? '#94a3b8' : '#be123c'} strokeWidth="2.2" strokeLinecap="round">
          <line x1={w / 2 - 7} x2={w / 2 + 7} y1={crownY + crownH / 2 - 7} y2={crownY + crownH / 2 + 7} />
          <line x1={w / 2 + 7} x2={w / 2 - 7} y1={crownY + crownH / 2 - 7} y2={crownY + crownH / 2 + 7} />
        </g>
      )}
    </svg>
  )
}

type Props = {
  records: ToothRecord[]
  plans: PlanItem[]
  selected?: number | null
  onSelect?: (tooth: number) => void
  dentition: 'permanent' | 'primary'
}

export function DentalChart({ records, plans, selected, onSelect, dentition }: Props) {
  const current = useMemo(() => currentTeeth(records), [records])
  const planned = useMemo(() => {
    const s = new Set<number>()
    for (const p of plans) if (p.tooth && ['proposed', 'awaiting_approval', 'approved', 'in_progress'].includes(p.status)) s.add(p.tooth)
    return s
  }, [plans])
  const set = dentition === 'permanent' ? PERMANENT : PRIMARY

  const Row = ({ teeth, upper }: { teeth: number[]; upper: boolean }) => (
    <div className={cn('flex items-end justify-center gap-0.5', !upper && 'items-start')}>
      {teeth.map((n, i) => {
        const cond = current.get(n)?.condition ?? 'healthy'
        const isSel = selected === n
        const label = `${n}: ${toothName(n)} — ${toothCondition[cond].label}${planned.has(n) ? ', trattamento pianificato' : ''}`
        return (
          <div key={n} className={cn('flex items-center', i === teeth.length / 2 && 'ml-2 border-l border-dashed border-line-strong pl-2')}>
            <button
              type="button"
              onClick={() => onSelect?.(n)}
              aria-label={label}
              aria-pressed={isSel}
              title={label}
              className={cn(
                'group relative flex flex-col items-center gap-1 rounded-lg px-0.5 py-1 transition-all',
                isSel ? 'bg-teal-50 ring-2 ring-teal' : 'hover:bg-canvas',
                onSelect ? 'cursor-pointer' : 'cursor-default',
              )}
            >
              {upper && <span className={cn('text-[10.5px] font-semibold tabular', isSel ? 'text-teal-700' : 'text-muted')}>{n}</span>}
              <ToothShape n={n} condition={cond} upper={upper} />
              {!upper && <span className={cn('text-[10.5px] font-semibold tabular', isSel ? 'text-teal-700' : 'text-muted')}>{n}</span>}
              {planned.has(n) && <span className={cn('absolute size-2 rounded-full bg-info ring-2 ring-white', upper ? 'top-5 right-0.5' : 'right-0.5 bottom-5')} aria-hidden />}
            </button>
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="scroll-thin overflow-x-auto pb-2">
      <div className="mx-auto w-max space-y-1.5 px-2">
        <p className="text-center text-[10.5px] font-semibold tracking-wider text-subtle uppercase">Arcata superiore</p>
        <Row teeth={set.upper} upper />
        <div className="relative my-1 h-px bg-line-strong">
          <span className="absolute top-1/2 left-0 -translate-y-1/2 bg-white pr-2 text-[10px] text-subtle">DX paziente</span>
          <span className="absolute top-1/2 right-0 -translate-y-1/2 bg-white pl-2 text-[10px] text-subtle">SX paziente</span>
        </div>
        <Row teeth={set.lower} upper={false} />
        <p className="text-center text-[10.5px] font-semibold tracking-wider text-subtle uppercase">Arcata inferiore</p>
      </div>
    </div>
  )
}

export function ChartLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
      {(Object.keys(toothCondition) as ToothCondition[]).map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className="size-3 rounded-[4px] border-[1.5px]" style={{ background: toothCondition[k].fill, borderColor: k === 'healthy' ? '#94a3b8' : toothCondition[k].color, borderStyle: k === 'missing' ? 'dashed' : 'solid' }} />
          {toothCondition[k].label}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-info" />Trattamento pianificato</span>
    </div>
  )
}
