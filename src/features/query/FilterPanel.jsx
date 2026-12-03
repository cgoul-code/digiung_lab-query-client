import { useEffect, useMemo, useRef } from 'react'
import { MultiSelect } from '../../components/MultiSelect.jsx'
import { FILTER_FIELDS } from '../../content/fields.js'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { tapTarget } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

export function FilterPanel({ draft, onChangeDraft, onApply, onClear, options, entries }) {
  const panelRef = useRef(null)
  const narrow = useNarrow()

  useEffect(() => {
    const handleMouseDown = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        onApply()
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    return () => document.removeEventListener('mousedown', handleMouseDown)
  }, [onApply])

  // The documents the draft selection keeps. Must match the server's rule
  // exactly (aggregate_workflow.load_documents), or this preview disagrees with
  // what gets analysed: values within a field are OR, fields are AND; a field may
  // hold several ';'-joined values, and each is trimmed + lowercased and matched
  // whole (not as a substring). Numbers (year) are compared as text.
  const matching = useMemo(() => {
    const norm = s => String(s ?? '').trim().toLowerCase()
    const active = Object.entries(draft).filter(([, vals]) => vals?.length > 0)
    const kept = (entries || []).filter(e => active.every(([key, vals]) => {
      const parts = new Set(String(e[key] ?? '').split(';').map(norm).filter(Boolean))
      return vals.some(val => parts.has(norm(val)))
    }))
    return { kept, count: active.length }
  }, [draft, entries])

  const titleMeta = useMemo(() => {
    const m = new Map()
    for (const e of (entries || [])) {
      if (!e?.tittel || m.has(e.tittel)) continue
      const parts = []
      if (e.publisert_av) parts.push(String(e.publisert_av))
      if (e.publisert_arstall) parts.push(String(e.publisert_arstall))
      if (parts.length) m.set(e.tittel, parts.join(' · '))
    }
    return m
  }, [entries])

  return (
    <div ref={panelRef} style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: narrow ? '12px' : '14px 16px', marginTop: 10, background: C.bg }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px 16px', marginBottom: 14 }}>
        {Object.entries(options).filter(([, vals]) => vals?.length > 0).map(([key, vals]) => {
          const label = FILTER_FIELDS.find(f => f.key === key)?.label ?? key
          const isTitle = key === 'tittel'
          return (
            <div key={key} style={isTitle ? { gridColumn: '1 / -1' } : undefined}>
              <MultiSelect label={label}
                options={vals}
                selected={draft[key] || []}
                onChange={v => onChangeDraft(key, v)}
                meta={isTitle ? (v => titleMeta.get(v)) : undefined}
                wide={isTitle} />
            </div>
          )
        })}
      </div>
      {(entries || []).length > 0 && (
        <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: matching.kept.length ? C.textMute : C.danger, marginBottom: 6 }}>
            {matching.count === 0
              ? `Uten filtre leser analysen alle ${entries.length} dokumentene.`
              : matching.kept.length === 0
                ? 'Ingen dokumenter passer med disse valgene — analysen får ingenting å lese.'
                : `Analysen leser ${matching.kept.length} av ${entries.length} dokumenter:`}
          </div>
          {matching.kept.length > 0 && (
            <div style={{
              maxHeight: 190, overflowY: 'auto',
              border: `1px solid ${C.border}`, borderRadius: 8, background: C.surface,
            }}>
              {matching.kept.map((e, i) => {
                const meta = [e.segment, e.dokumentkategori, e.publisert_av, e.publisert_arstall]
                  .map(v => (v == null ? '' : String(v).trim())).filter(Boolean).join(' · ')
                return (
                  <div key={`${e.tittel || ''}-${i}`} style={{
                    padding: '6px 10px', fontSize: 12.5, color: C.text,
                    borderTop: i === 0 ? 'none' : `1px solid ${C.border}`,
                  }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      title={e.tittel || ''}>
                      {e.tittel || <span style={{ color: C.textFaint, fontStyle: 'italic' }}>uten tittel</span>}
                    </div>
                    {meta && (
                      <div style={{ fontSize: 11, color: C.textFaint, marginTop: 1,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{meta}</div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, borderTop: `1px solid ${C.border}`, paddingTop: 12 }}>
        <button onClick={onApply} style={{
          fontSize: 13, padding: '7px 16px', borderRadius: 8,
          border: 'none', background: C.accent, color: C.onAccent, cursor: 'pointer', fontWeight: 500,
          ...tapTarget(narrow),
        }}>Bruk filtre</button>
        <button onClick={onClear} style={{
          fontSize: 13, padding: '7px 14px', borderRadius: 8,
          border: `1px solid ${C.border}`, background: 'none', color: C.textMute, cursor: 'pointer',
          ...tapTarget(narrow),
        }}>Nullstill</button>
      </div>
    </div>
  )
}
