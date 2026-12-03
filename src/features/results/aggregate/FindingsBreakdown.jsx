import { useState } from 'react'
import { useDocHref } from '../../../app/contexts.js'
import { Chevron } from '../../../components/icons.jsx'
import { normTitle } from '../../../lib/findings.js'
import { C } from '../../../theme/theme.js'
import { FindingDetail } from './FindingDetail.jsx'

// The evidence half of a result: every finding followed by the documents behind
// it. Shared by all analysis types — only the shape of what each document
// contributed differs, and FindingSource absorbs that.
export function FindingsBreakdown({ items, perDoc, spec }) {
  const [open, setOpen] = useState(false)
  const [leftoversOpen, setLeftoversOpen] = useState(false)
  const docHref = useDocHref()
  const byTitle = new Map()
  for (const e of perDoc) {
    const k = normTitle(e.tittel || e.filename)
    if (k && !byTitle.has(k)) byTitle.set(k, e)
  }
  const cited = new Set()
  for (const item of items) {
    for (const s of item.sources || []) {
      const k = normTitle(typeof s === 'object' ? s.tittel : s)
      if (byTitle.has(k)) cited.add(k)
    }
  }
  const leftovers = perDoc.filter(e => !cited.has(normTitle(e.tittel || e.filename)))
  const heading = { fontSize: 14, fontWeight: 500, color: C.text, margin: '4px 0 2px' }

  return (
    <>
      {/* A hard break: everything below is evidence for what's above. */}
      <div style={{ marginTop: 22, paddingTop: 18, borderTop: `3px solid ${C.borderHi}` }}>
        <div
          onClick={() => setOpen(o => !o)}
          style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', width: 'fit-content' }}
        >
          <Chevron open={open} />
          <div style={heading}>Analyse per funn ({items.length})</div>
        </div>
        <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 2, marginBottom: 2, paddingLeft: 19 }}>
          Hva som er trukket ut av hvert dokument bak det enkelte funnet.
        </div>
        {open && (items.length === 0
          ? <div style={{ fontSize: 14, color: C.textFaint, padding: '0.5rem 0' }}>Ingen funn å bryte ned.</div>
          : items.map((item, i) => <FindingDetail key={i} item={item} byTitle={byTitle} spec={spec} />))}
      </div>
      {leftovers.length > 0 && (
        <div style={{ marginTop: 22, paddingTop: 18, borderTop: `1px solid ${C.border}` }}>
          <div
            onClick={() => setLeftoversOpen(o => !o)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', width: 'fit-content' }}
          >
            <Chevron open={leftoversOpen} />
            <div style={heading}>Dokumenter uten sitater i funnene over ({leftovers.length})</div>
          </div>
          <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 2, marginBottom: 2, paddingLeft: 19 }}>
            Lest og analysert, men ingen av funnene over viser til dem som kilde.
          </div>
          {leftoversOpen && (
            <div style={{ marginTop: 8 }}>
              {leftovers.map((entry, i) => {
                const parts = [entry.tittel || entry.filename]
                if (entry.publisert_av) parts.push(entry.publisert_av)
                if (entry.publisert_arstall) parts.push(String(entry.publisert_arstall))
                const label = parts.filter(Boolean).join(' · ')
                const url = docHref(entry)
                return (
                  <div key={i} style={{
                    fontSize: 13, color: C.textMute, lineHeight: 1.6,
                    paddingLeft: 12, borderLeft: `2px solid ${C.border}`, marginBottom: 4,
                  }}>
                    {url
                      ? <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: C.accent, textDecoration: 'none' }}>{label} ↗</a>
                      : label}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </>
  )
}
