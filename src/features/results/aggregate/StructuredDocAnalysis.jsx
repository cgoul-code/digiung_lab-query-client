import { useId, useState } from 'react'
import { useDocHref } from '../../../app/contexts.js'
import { Locator } from '../../../components/Locator.jsx'
import { SectionToggle } from '../../../components/SectionToggle.jsx'
import { pageLocator } from '../../../lib/format.js'
import { safeHref } from '../../../lib/url.js'
import { C } from '../../../theme/theme.js'
import { DocAnswerTable } from './DocAnswerTable.jsx'
import { LabeledList } from './LabeledList.jsx'
import { tintFor } from './tint.js'

// One document's full answer, in the shape its template asked for.
export function StructuredDocAnalysis({ entry, spec }) {
  const [showChunks, setShowChunks] = useState(false)
  const chunksId = useId()
  const docHref = useDocHref()
  const s = entry.structured || {}
  const parts = [entry.tittel || entry.filename]
  if (entry.publisert_av) parts.push(entry.publisert_av)
  if (entry.publisert_arstall) parts.push(String(entry.publisert_arstall))
  const heading = parts.filter(Boolean).join(' · ')
  const url = docHref(entry)
  const chunks = entry.chunks || []
  const notes = spec?.docNotes || []

  // One row per thing the template asked for, in the order it declared them:
  // the assessments shown before the lists, then the lists, then the rest.
  const rows = []
  const addNote = (f) => {
    if (s[f.key]) rows.push({ key: f.key, label: f.label, values: [String(s[f.key])] })
  }
  notes.filter(f => f.lead).forEach(addNote)
  for (const f of (spec?.docFields || [])) {
    const values = (s[f.key] || []).filter(v => String(v).trim())
    if (values.length) rows.push({ key: f.key, label: f.label, values, tint: tintFor(f) })
  }
  notes.filter(f => !f.lead).forEach(addNote)

  return (
    <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14, marginTop: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8, color: C.text }}>
        {url
          ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, textDecoration: 'none' }}>{heading} ↗</a>
          : heading}
      </div>
      <DocAnswerTable rows={rows} />
      {/* Nothing declared, or nothing matched it — show what came back anyway. */}
      {rows.length === 0 && <LabeledList label="Funn" values={entry.findings} />}
      {chunks.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <SectionToggle open={showChunks} onToggle={() => setShowChunks(p => !p)} label={`Kildehenvisninger (${chunks.length})`} controls={chunksId} />
          {showChunks && <div id={chunksId}>{chunks.map((c, i) => (
            <div key={i} style={{ fontSize: 12, color: C.textMute, marginTop: 6, paddingLeft: 12, borderLeft: `2px solid ${C.border}`, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {pageLocator(entry.filename, c.page) && <><Locator>{pageLocator(entry.filename, c.page)}</Locator>{' '}</>}{c.excerpt}
              {safeHref(c.deep_link) && <> <a href={safeHref(c.deep_link)} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, whiteSpace: 'nowrap' }}>til sitatet</a></>}
            </div>
          ))}</div>}
        </div>
      )}
    </div>
  )
}
