import { useId, useState } from 'react'
import { useDocHref } from '../../../app/contexts.js'
import { Locator } from '../../../components/Locator.jsx'
import { SectionToggle } from '../../../components/SectionToggle.jsx'
import { chunksForPages } from '../../../lib/findings.js'
import { pageLocator } from '../../../lib/format.js'
import { safeHref } from '../../../lib/url.js'
import { C } from '../../../theme/theme.js'
import { LabeledList } from './LabeledList.jsx'
import { LeadNotes } from './LeadNotes.jsx'

// One document's contribution to one finding: what was pulled out of it, and
// the passages it was pulled from.
export function FindingSource({ source, entry, spec }) {
  const [open, setOpen] = useState(false)
  const quotesId = useId()
  const docHref = useDocHref()
  const isObj = source && typeof source === 'object'
  const tittel = isObj ? (source.tittel || '') : String(source)
  const pages = isObj ? (source.pages || []) : []

  if (!entry) {
    // The synthesis named a source the per-document pass didn't produce — say
    // so rather than drop the reference.
    return (
      <div style={{ fontSize: 12.5, color: C.textFaint, marginTop: 10, fontStyle: 'italic' }}>
        {tittel}{pages.length ? ` (s. ${pages.join(', ')})` : ''} — ingen utdrag tilgjengelig
      </div>
    )
  }

  const s = entry.structured || {}
  // A structured document comes back as an object, everything else as a plain
  // list of findings — both answer «what did this document contribute». Under a
  // finding there is room for one list, so it is the first field the template
  // declared: what the document was read for.
  const lead = spec?.docFields?.[0]
  const extracted = (lead && s[lead.key]?.length) ? s[lead.key] : (entry.findings || [])
  const leadNotes = (spec?.docNotes || []).filter(f => f.lead && s[f.key])
  const chunks = chunksForPages(entry, pages)
  const parts = [entry.tittel || entry.filename]
  if (entry.publisert_av) parts.push(entry.publisert_av)
  if (entry.publisert_arstall) parts.push(String(entry.publisert_arstall))
  const heading = parts.filter(Boolean).join(' · ')
  const url = docHref(entry)

  return (
    <div style={{ marginTop: 12, paddingLeft: 12, borderLeft: `3px solid ${C.accentSoft}` }}>
      <div style={{ fontWeight: 600, fontSize: 13, color: C.text, marginBottom: 4 }}>
        {url
          ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, textDecoration: 'none' }}>{heading} ↗</a>
          : heading}
      </div>
      <LeadNotes notes={leadNotes} values={s} fontSize={12.5} gap={6} />
      <LabeledList label="Trukket ut fra dokumentet" values={extracted} />
      {chunks.length > 0 && (
        <div style={{ marginTop: 6 }}>
          <SectionToggle open={open} onToggle={() => setOpen(p => !p)} label={`Sitater (${chunks.length})`} controls={quotesId} />
          {open && <div id={quotesId}>{chunks.map((c, i) => (
            <div key={i} style={{ fontSize: 12, color: C.textMute, marginTop: 6, paddingLeft: 12, borderLeft: `2px solid ${C.border}`, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {pageLocator(entry.filename, c.page) && <><Locator>{pageLocator(entry.filename, c.page)}</Locator>{' '}</>}«{c.excerpt}»
              {safeHref(c.deep_link) && <> <a href={safeHref(c.deep_link)} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, whiteSpace: 'nowrap' }}>til sitatet</a></>}
            </div>
          ))}</div>}
        </div>
      )}
    </div>
  )
}
