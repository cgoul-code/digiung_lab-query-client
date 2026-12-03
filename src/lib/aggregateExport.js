import { pageLocator } from './format.js'
import { outputKeyFor, QUERY_TYPES, specFor } from './registry.js'

// A finished analysis as Markdown, built from the result itself, so it can be
// copied or saved even when the server has forgotten the job (the .docx/PDF
// report needs it). Same shape as a skill answer: the question as heading, a
// meta line, then the synthesis and the sources behind each finding.

const asList = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v])
// One line of plain text: a newline, or a leading '#', '-', '>' or '1.', in a
// label from the model would otherwise start a new heading or list item.
const inline = (v) => String(v).replace(/\s*\n+\s*/g, ' ').trim().replace(/^([#>+-]|\d+\.)/, '\\$1')
const text = (v) => inline(v && typeof v === 'object' ? (v.label || v.tittel || JSON.stringify(v)) : v)
// [name](url) breaks on a ']' in the name or a ')' or space in the url.
const linkText = (v) => String(v).replace(/([\\[\]])/g, '\\$1')
const URL_ESCAPES = { ' ': '%20', '(': '%28', ')': '%29' }
const linkUrl = (v) => String(v).replace(/[ ()]/g, c => URL_ESCAPES[c])
const link = (name, url) => `[${linkText(name)}](${linkUrl(url)})`

function sourceLine(sources, docHref) {
  const parts = asList(sources).map(s => {
    const isObj = s && typeof s === 'object'
    const name = inline(isObj ? (s.tittel || s.filename || '') : s)
    const pages = isObj && s.pages?.length ? ` (s. ${s.pages.join(', ')})` : ''
    const url = isObj ? docHref(s) : ''
    return (url ? link(name, url) : name) + pages
  }).filter(Boolean)
  return parts.length ? `*Kilder:* ${parts.join('; ')}` : ''
}

function labeled(label, values) {
  const vals = asList(values)
  if (!vals.length) return []
  return [`**${label}:**`, ...vals.map(v => `- ${text(v)}`), '']
}

function itemLines(item, { spec, queryType, docHref }) {
  const lines = [`### ${text(item.label || item.title || 'Funn')}`, '']
  const description = item.beskrivelse || item.description
  if (description) lines.push(String(description).trim(), '')
  if (spec) spec.itemFields.forEach(f => lines.push(...labeled(f.label, item[f.key])))
  if (queryType === 'personas') {
    lines.push(...labeled('Utfordringer', item.challenges), ...labeled('Behov', item.needs))
  }
  const src = sourceLine(item.sources, docHref)
  if (src) lines.push(src, '')
  return lines
}

function perDocLines(entry, { spec, docHref }) {
  const url = docHref(entry)
  const name = inline(entry.tittel || entry.filename || 'Dokument')
  const lines = [`### ${url ? link(name, url) : name}`, '']
  const s = entry.structured
  if (spec && s && typeof s === 'object') {
    ;[...spec.docNotes, ...spec.docFields].forEach(f => lines.push(...labeled(f.label, s[f.key])))
  } else {
    asList(entry.findings).forEach(f => lines.push(`- ${text(f)}`))
    lines.push('')
  }
  ;(entry.chunks || []).forEach(c => {
    const where = pageLocator(entry.filename, c.page, { short: true })
    lines.push(`> ${where ? `${where}: ` : ''}${String(c.excerpt || '').replace(/\n+/g, ' ')}`)
  })
  if (entry.chunks?.length) lines.push('')
  return lines
}

export function aggregateResultToMarkdown(data, { bankName, docHref }) {
  const queryType = data.query_type
  const label = QUERY_TYPES.find(q => q.key === queryType)?.label || queryType || 'Analyse'
  const spec = specFor(queryType)
  const items = data[outputKeyFor(queryType)] || []
  const perDoc = data.per_doc_findings || []

  const meta = [`**Analyse:** ${label}`]
  if (data.index_name) meta.push(`**Dokumentbank:** ${bankName(data.index_name)}`)
  meta.push(`**Dokumenter:** ${data.documents_visited ?? perDoc.length}, ${data.documents_with_findings ?? 0} med funn`)
  // The day the analysis ran, not the day it was copied: an entry reopened
  // from the samtalelogg keeps its own date.
  const ranAt = data._finished_at ? new Date(data._finished_at) : new Date()
  meta.push(`**Dato:** ${ranAt.toISOString().slice(0, 10)}`)

  const lines = [`# ${String(data.question || '').trim() || label}`, '', meta.join(' · '), '']
  if (data.aggregated !== false) {
    // Same order as the card and the server report: the lead fields, the
    // findings, then the rest.
    const top = (lead) => spec?.topFields.filter(f => !!f.lead === lead)
      .forEach(f => lines.push(...labeled(f.label, data[f.key])))
    top(true)
    if (items.length) {
      lines.push('## Funn på tvers av dokumentene', '')
      items.forEach(item => lines.push(...itemLines(item, { spec, queryType, docHref })))
    }
    top(false)
  }
  if (perDoc.length) {
    lines.push('## Analyse per dokument', '')
    perDoc.forEach(entry => lines.push(...perDocLines(entry, { spec, docHref })))
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n')
}
