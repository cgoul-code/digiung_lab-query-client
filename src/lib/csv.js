import { entrySource } from './keys.js'

// CSV for a Microsoft Teams / Lists import: comma-separated with RFC 4180
// quoting, CRLF line endings, and a UTF-8 BOM so both Lists and Excel read the
// Norwegian characters correctly instead of mojibake.
export const CSV_COLUMNS = [
  { header: 'Tittel',           value: e => e.tittel || '' },
  { header: 'Kilde',            value: e => entrySource(e) },
  { header: 'Kildetype',        value: e => (e.url ? 'Nettside' : 'Fil') },
  { header: 'Segment',          value: e => e.segment || '' },
  { header: 'Dokumentkategori', value: e => e.dokumentkategori || '' },
  { header: 'Publisert av',     value: e => e.publisert_av || '' },
  { header: 'Årstall',          value: e => e.publisert_arstall ?? '' },
  { header: 'Type kilde',       value: e => e.type_kilde || '' },
  { header: 'Målgruppe',        value: e => e.malgruppe || '' },
  { header: 'Antall deltakere', value: e => e.antall_deltakere || '' },
  { header: 'Kilde-URL',        value: e => e.kilde_url || e.url || '' },
  { header: 'Oppsummering',     value: e => e.oppsummering || '' },
]

export function csvCell(v) {
  const s = String(v ?? '')
  // A leading =, +, - or @ makes a spreadsheet read the text as a formula.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function entriesToCsv(entries) {
  const rows = [CSV_COLUMNS.map(c => csvCell(c.header)).join(',')]
  for (const e of entries) rows.push(CSV_COLUMNS.map(c => csvCell(c.value(e))).join(','))
  return '\uFEFF' + rows.join('\r\n') + '\r\n'
}

export function downloadEntriesCsv(entries, indexName) {
  const blob = new Blob([entriesToCsv(entries)], { type: 'text/csv;charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = `${indexName || 'dokumentbank'}-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 0)
}
