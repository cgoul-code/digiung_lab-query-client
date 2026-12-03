import { FILTER_FIELDS } from '../content/fields.js'
import { pageLocator } from './format.js'
import { safeHref } from './url.js'

// A skill result as Markdown to paste into Teams or elsewhere: the question as
// heading, the answer as the model wrote it, and the sources as a numbered list
// with links, so the [n] in the text still resolve for the reader.
export function skillMetaLine(data, bankName) {
  const meta = [`**Skill:** ${data.skill_label || data.skill}`]
  if (data.index_name) meta.push(`**Dokumentbank:** ${bankName(data.index_name)}`)
  Object.entries(data.filters || {}).forEach(([k, v]) => {
    meta.push(`**${FILTER_FIELDS.find(f => f.key === k)?.label ?? k}:** ${Array.isArray(v) ? v.join(', ') : v}`)
  })
  meta.push(`**Dato:** ${new Date().toISOString().slice(0, 10)}`)
  return meta.join(' · ')
}

// A whole samtale: the first question as title, then every turn as its own
// section with its own sources — each turn searched anew, so its [n] are its own.
export function skillSessionToMarkdown(session, ctx) {
  const turns = (session.turns || []).filter(t => !t._loading && !t._error && t.answer)
  const lines = [`# Samtale: ${String(turns[0]?.question || '').trim()}`, '', skillMetaLine(session, ctx.bankName), '']
  turns.forEach(t => lines.push(skillResultToMarkdown(t, { ...ctx, level: 2, meta: false })))
  return lines.join('\n')
}

export function skillResultToMarkdown(data, { bankName, docHref, level = 1, meta = true }) {
  const h = '#'.repeat(level)
  const lines = [`${h} ${String(data.question || '').trim()}`, '']
  if (meta) lines.push(skillMetaLine(data, bankName), '')
  lines.push(String(data.answer || '').trim(), '')
  const sources = data.sources || []
  if (sources.length) {
    lines.push(level > 1 ? `**Kilder**` : '## Kilder', '')
    sources.forEach((src, i) => {
      const n = src.n ?? i + 1
      const name = src.tittel || src.filename || 'ukjent'
      const url = safeHref(src.deep_link) || docHref(src)
      const page = pageLocator(src.filename, src.page_number, { short: true })
      const extra = [page, src.publisert_av].filter(Boolean).join(', ')
      lines.push(`${n}. ${url ? `[${name}](${url})` : name}${extra ? ` (${extra})` : ''}`)
    })
    lines.push('')
  }
  return lines.join('\n')
}

// A skill as the Markdown file it is passed around as: front matter for what
// the panel shows, the prompt as the body. The server reads the same shape.
export function skillToMarkdown(s) {
  const one = (v) => String(v ?? '').replace(/\n+/g, ' ').trim()
  return `---\nname: ${one(s.label)}\ndescription: ${one(s.description)}\ntop_k: ${s.top_k ?? 10}\n${s.dialog ? 'dialog: true\n' : ''}---\n\n${s.prompt || ''}\n`
}
