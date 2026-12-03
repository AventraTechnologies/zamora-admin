/** Esporta righe in CSV (separatore ";" e BOM UTF-8 per l'apertura corretta in Excel italiano) */
export function exportCSV(filename: string, columns: { header: string; value: (row: any) => unknown }[], rows: any[]) {
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [columns.map((c) => esc(c.header)).join(';')]
  for (const r of rows) lines.push(columns.map((c) => esc(c.value(r))).join(';'))
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
