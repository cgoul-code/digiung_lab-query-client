export function relTime(ts) {
  const s = Math.floor((Date.now() - ts) / 1000)
  if (s < 60) return 'nå nettopp'
  const m = Math.floor(s / 60); if (m < 60) return `${m} min siden`
  const h = Math.floor(m / 60); if (h < 24) return `${h} t siden`
  const d = Math.floor(h / 24); if (d < 7) return `${d} d siden`
  return new Date(ts).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })
}

export const mdSlug = (s) => String(s || 'svar').toLowerCase()
  .replace(/[^a-z0-9æøå]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'svar'

// A .docx is split into sections, not printed pages, so its locator reads
// "Seksjon N"; PDFs keep page numbers. Returns null when there is no locator.
export function pageLocator(filename, page, { short = false } = {}) {
  if (page == null || String(page).trim() === '') return null
  if (/\.docx$/i.test(filename || '')) return `Seksjon ${page}`
  return short ? `s. ${page}` : `Side ${page}`
}

// The server names the file after the question (query_server.py
// aggregate_report); the same name is built here when the browser can't read
// Content-Disposition (it must be in the server's CORS expose headers).
export function reportFilename(question, fmt) {
  const slug = [...(question || 'rapport').slice(0, 40)].map(c => /[\p{L}\p{N}]/u.test(c) ? c : '_').join('')
  return `${slug || 'rapport'}.${fmt}`
}

// How long an analysis is likely to take, said before it starts. Measured on
// the dev server: 13–17 s for banks of 2–5 documents (one of them a 178-page
// PDF), since the documents are read in parallel. Larger banks are a guess.
export function runEstimate(docCount) {
  if (!docCount || docCount <= 15) return 'vanligvis under ett minutt'
  if (docCount <= 60) return 'vanligvis et par minutter'
  return 'kan ta flere minutter'
}

export function formatEta(seconds) {
  if (seconds < 45) return 'under ett minutt'
  const mins = Math.round(seconds / 60)
  if (mins < 60) return `ca. ${mins} min`
  const h = Math.floor(mins / 60)
  return `ca. ${h} t ${mins % 60} min`
}

export function formatBytes(n) {
  if (!n) return ''
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} kB` : `${(n / 1024 / 1024).toFixed(1)} MB`
}
