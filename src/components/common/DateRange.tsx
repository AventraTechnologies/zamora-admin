import { useState } from 'react'
import { CalendarRange } from 'lucide-react'
import { addDays, addMonths, parseDate, startOfMonth, startOfWeek, toISODate } from '@/utils/date'
import { Menu } from '@/components/ui/Menu'
import { Modal } from '@/components/ui/Overlay'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Form'
import { formatDate } from '@/utils/format'

export type DateRangeValue = { from: string; to: string; preset: string }

export const PRESETS: { id: string; label: string; range: () => { from: Date; to: Date } }[] = [
  { id: 'today', label: 'Oggi', range: () => ({ from: new Date(), to: new Date() }) },
  { id: '7d', label: 'Ultimi 7 giorni', range: () => ({ from: addDays(new Date(), -6), to: new Date() }) },
  { id: 'week', label: 'Questa settimana', range: () => ({ from: startOfWeek(new Date()), to: new Date() }) },
  { id: '30d', label: 'Ultimi 30 giorni', range: () => ({ from: addDays(new Date(), -29), to: new Date() }) },
  { id: 'month', label: 'Questo mese', range: () => ({ from: startOfMonth(new Date()), to: new Date() }) },
  { id: 'lastMonth', label: 'Mese scorso', range: () => ({ from: addMonths(startOfMonth(new Date()), -1), to: addDays(startOfMonth(new Date()), -1) }) },
  { id: '90d', label: 'Ultimi 90 giorni', range: () => ({ from: addDays(new Date(), -89), to: new Date() }) },
  { id: 'year', label: 'Anno in corso', range: () => ({ from: new Date(new Date().getFullYear(), 0, 1), to: new Date() }) },
  { id: '12m', label: 'Ultimi 12 mesi', range: () => ({ from: addMonths(startOfMonth(new Date()), -11), to: new Date() }) },
]

export function presetRange(id: string): DateRangeValue {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[4]
  const r = p.range()
  return { from: toISODate(r.from), to: toISODate(r.to), preset: p.id }
}

/** Periodo di confronto: stesso intervallo "da inizio periodo" nel mese/anno/settimana precedente, altrimenti pari durata */
export function previousRange(r: { from: string; to: string; preset?: string }) {
  if (r.preset === "month" || r.preset === "year" || r.preset === "week") {
    const shift = (d: Date) => (r.preset === "month" ? addMonths(d, -1) : r.preset === "year" ? addMonths(d, -12) : addDays(d, -7))
    return { from: toISODate(shift(parseDate(r.from))), to: toISODate(shift(parseDate(r.to))) }
  }
  const from = parseDate(r.from), to = parseDate(r.to)
  const days = Math.round((to.getTime() - from.getTime()) / 86400000) + 1
  return { from: toISODate(addDays(from, -days)), to: toISODate(addDays(from, -1)) }
}

export function DateRangePicker({ value, onChange, presets = PRESETS.map((p) => p.id) }: { value: DateRangeValue; onChange: (v: DateRangeValue) => void; presets?: string[] }) {
  const [custom, setCustom] = useState(false)
  const [draft, setDraft] = useState({ from: value.from, to: value.to })
  const label = value.preset === 'custom' ? `${formatDate(value.from)} – ${formatDate(value.to)}` : PRESETS.find((p) => p.id === value.preset)?.label
  return (
    <>
      <Menu
        width={220}
        trigger={(p) => (
          <Button {...p} icon={<CalendarRange className="size-4 text-muted" />}>
            {label}
          </Button>
        )}
        items={[
          ...PRESETS.filter((p) => presets.includes(p.id)).map((p) => ({ label: p.label, onSelect: () => onChange(presetRange(p.id)), hint: value.preset === p.id ? '✓' : undefined })),
          { type: 'separator' as const },
          { label: 'Personalizzato…', onSelect: () => { setDraft({ from: value.from, to: value.to }); setCustom(true) } },
        ]}
      />
      <Modal
        open={custom}
        onClose={() => setCustom(false)}
        title="Periodo personalizzato"
        size="sm"
        footer={
          <>
            <Button onClick={() => setCustom(false)}>Annulla</Button>
            <Button variant="primary" disabled={!draft.from || !draft.to || draft.to < draft.from} onClick={() => { onChange({ ...draft, preset: 'custom' }); setCustom(false) }}>
              Applica periodo
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dal">{(p) => <Input {...p} type="date" value={draft.from} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} />}</Field>
          <Field label="Al" error={draft.to && draft.from && draft.to < draft.from ? 'La data finale precede quella iniziale' : undefined}>
            {(p) => <Input {...p} type="date" value={draft.to} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} />}
          </Field>
        </div>
      </Modal>
    </>
  )
}
