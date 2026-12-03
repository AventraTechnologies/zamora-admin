let counter = 0

/** ID univoco locale (in produzione gli ID sono assegnati dal database) */
export function uid(prefix = 'id') {
  counter = (counter + 1) % 1e6
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/** Prossimo codice leggibile, es. nextCode('PAZ', existing) -> PAZ-0124 */
export function nextCode(prefix: string, existing: { code: string }[], pad = 4) {
  let max = 0
  for (const e of existing) {
    const n = Number(e.code.split('-').pop())
    if (Number.isFinite(n) && n > max) max = n
  }
  return `${prefix}-${String(max + 1).padStart(pad, '0')}`
}
