import { useEffect, useMemo, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck } from 'lucide-react'
import type { MovementType, StockItemType, StockMovement } from '@/types'
import { useDB } from '@/store/db'
import { useStaffMap } from '@/hooks/data'
import { Modal } from '@/components/ui/Overlay'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select } from '@/components/ui/Form'
import { Segmented } from '@/components/ui/Tabs'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/Feedback'
import { useToast } from '@/components/ui/Toast'
import { movementType, stockStatus } from '@/lib/labels'
import { fullName, stockFlags } from '@/services/derived'
import { recordMovement } from '@/services/operations'
import { toISODate } from '@/utils/date'
import { formatDateTime, formatNumber } from '@/utils/format'
import { cn } from '@/utils/cn'

export type StockLike = { id: string; name: string; quantity: number; unit: string; minStock: number; expiry?: string }

const REASONS: Record<MovementType, string[]> = {
  in: ['Ricevimento merce', 'Reso da reparto', 'Correzione carico'],
  out: ['Utilizzo in poltrona', 'Utilizzo per trattamento', 'Scaduto / smaltito', 'Danneggiato', 'Reso al fornitore'],
  adjustment: ['Inventario periodico', 'Correzione errore di registrazione'],
}

export function StockFlags({ item, warnDays }: { item: StockLike; warnDays: number }) {
  const flags = stockFlags(item.quantity, item.minStock, item.expiry, warnDays, toISODate(new Date()))
  if (!flags.length) return <StatusBadge def={stockStatus.ok} />
  return <span className="flex flex-wrap gap-1">{flags.map((f) => <StatusBadge key={f} def={stockStatus[f]} />)}</span>
}

export function StockBar({ item }: { item: StockLike }) {
  const max = Math.max(item.minStock * 3, item.quantity, 1)
  const pct = Math.min(100, (item.quantity / max) * 100)
  const tone = item.quantity <= 0 ? 'bg-danger' : item.quantity <= item.minStock ? 'bg-warning' : 'bg-teal'
  return (
    <div className="w-24">
      <div className="flex items-baseline justify-between text-[13px]"><span className="font-semibold tabular">{formatNumber(item.quantity)}</span><span className="text-[11px] text-muted">{item.unit}</span></div>
      <div className="mt-1 h-1.5 rounded-full bg-line"><div className={cn('h-full rounded-full', tone)} style={{ width: `${pct}%` }} /></div>
      <p className="mt-0.5 text-[10.5px] text-subtle">min {item.minStock}</p>
    </div>
  )
}

export function MovementModal({ itemType, item, initialType = 'out', onClose }: { itemType: StockItemType; item: StockLike | null; initialType?: MovementType; onClose: () => void }) {
  const toast = useToast()
  const [type, setType] = useState<MovementType>(initialType)
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState('')
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { if (item) { setType(initialType); setQty(''); setReason(REASONS[initialType][0]); setCustom(''); setErr('') } }, [item, initialType])
  useEffect(() => setReason(REASONS[type][0]), [type])
  if (!item) return null
  const n = Number(qty.replace(',', '.'))
  const after = type === 'in' ? item.quantity + n : type === 'out' ? item.quantity - n : n
  const finalReason = reason === '__other' ? custom : reason
  const submit = async () => {
    if (!qty || !Number.isFinite(n) || n < 0 || (type !== 'adjustment' && n === 0)) return setErr('Inserisci una quantità valida')
    if (type === 'out' && n > item.quantity) return setErr(`Disponibili solo ${item.quantity} ${item.unit}`)
    if (!finalReason.trim()) return setErr('Indica il motivo')
    setBusy(true)
    try {
      const mv = await recordMovement(itemType, item.id, type, n, finalReason)
      toast.success('Movimento registrato', `${item.name}: ${mv.delta > 0 ? '+' : ''}${mv.delta} ${item.unit} · giacenza ${mv.balanceAfter}`)
      onClose()
    } catch (e) { toast.fromError(e) } finally { setBusy(false) }
  }
  return (
    <Modal open={!!item} onClose={onClose} title="Registra movimento" description={`${item.name} · giacenza attuale ${item.quantity} ${item.unit}`}
      footer={<><Button onClick={onClose}>Annulla</Button><Button variant="primary" loading={busy} onClick={submit}>Registra movimento</Button></>}>
      <div className="space-y-4">
        <Segmented value={type} onChange={setType} options={[{ value: 'in', label: 'Carico' }, { value: 'out', label: 'Scarico' }, { value: 'adjustment', label: 'Rettifica' }]} />
        <Field label={type === 'adjustment' ? 'Giacenza contata' : 'Quantità'} required error={err} hint={type === 'adjustment' ? 'Inserisci la quantità fisicamente presente: la differenza viene registrata come movimento.' : undefined}>
          {(p) => <Input {...p} data-autofocus inputMode="decimal" value={qty} onChange={(e) => { setQty(e.target.value); setErr('') }} placeholder={item.unit} />}
        </Field>
        <Field label="Motivo" required>
          {(p) => <Select {...p} value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS[type].map((r) => <option key={r}>{r}</option>)}<option value="__other">Altro…</option></Select>}
        </Field>
        {reason === '__other' && <Field label="Specifica il motivo" required>{(p) => <Input {...p} value={custom} onChange={(e) => setCustom(e.target.value)} />}</Field>}
        {qty && Number.isFinite(n) && (
          <p className="rounded-lg bg-canvas px-3 py-2 text-[13px]">Giacenza dopo il movimento: <span className={cn('font-semibold tabular', after < 0 ? 'text-danger' : after <= item.minStock ? 'text-warning-700' : 'text-ink')}>{formatNumber(after)} {item.unit}</span></p>
        )}
      </div>
    </Modal>
  )
}

export function MovementActions({ onPick, disabled }: { onPick: (t: MovementType) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={disabled} icon={<ArrowDownToLine className="size-3.5" />} onClick={() => onPick('in')}>Carico</Button>
      <Button size="sm" disabled={disabled} icon={<ArrowUpFromLine className="size-3.5" />} onClick={() => onPick('out')}>Scarico</Button>
      <Button size="sm" disabled={disabled} icon={<ClipboardCheck className="size-3.5" />} onClick={() => onPick('adjustment')}>Rettifica</Button>
    </div>
  )
}

export function MovementHistory({ itemType, itemId, limit = 40 }: { itemType: StockItemType; itemId: string; limit?: number }) {
  const movements = useDB((s) => s.movements)
  const sMap = useStaffMap()
  const list = useMemo(() => movements.filter((m) => m.itemType === itemType && m.itemId === itemId).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit), [movements, itemType, itemId, limit])
  if (!list.length) return <EmptyState title="Nessun movimento registrato" />
  return (
    <ul className="divide-y divide-line rounded-lg border border-line">
      {list.map((m) => <MovementRow key={m.id} m={m} who={fullName(sMap.get(m.staffId))} />)}
    </ul>
  )
}

export function MovementRow({ m, who, name }: { m: StockMovement; who: string; name?: string }) {
  return (
    <li className="flex items-center gap-3 px-3 py-2.5 text-[13px]">
      <span className={cn('w-14 text-right font-semibold tabular', m.delta > 0 ? 'text-success' : 'text-danger')}>{m.delta > 0 ? '+' : ''}{formatNumber(m.delta)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate">{name ? <span className="font-medium">{name} · </span> : null}{m.reason}{m.reference ? <span className="text-muted"> · {m.reference}</span> : ''}</p>
        <p className="text-xs text-muted">{formatDateTime(m.at)} · {who}</p>
      </div>
      <Badge tone={movementType[m.type].tone}>{movementType[m.type].label}</Badge>
      <span className="w-14 text-right text-xs text-muted tabular">→ {formatNumber(m.balanceAfter)}</span>
    </li>
  )
}
