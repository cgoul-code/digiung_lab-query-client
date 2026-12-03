import { C } from '../../theme/theme.js'

// After a build: every document's outcome, filterable by status.
export function BuildResults({ job, docResults, docCounts, docFilter, setDocFilter, filteredDocs }) {
  return (
    <>
      {(job.status === 'done' || job.status === 'error') && docResults.length > 0 && (
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
          <div style={{ display: 'flex', gap: 6, padding: '8px 10px', borderBottom: `1px solid ${C.border}`, background: C.bg, flexWrap: 'wrap' }}>
            {[
              { key: 'all',     label: 'Alle' },
              { key: 'new',     label: 'Nye' },
              { key: 'skipped', label: 'Hoppet over' },
              { key: 'failed',  label: 'Feilet' },
            ].map(t => {
              const n = docCounts[t.key]
              const active = docFilter === t.key
              return (
                <button key={t.key} onClick={() => setDocFilter(t.key)} style={{
                  padding: '4px 10px', fontSize: 12, borderRadius: 6,
                  border: `1px solid ${active ? C.accent : C.border}`,
                  background: active ? C.accentBg : C.surface,
                  color: active ? C.accent : C.textMute,
                  cursor: 'pointer', fontFamily: 'inherit', fontWeight: 500,
                }}>
                  {t.label} <span style={{ color: active ? C.accent : C.textFaint, marginLeft: 2 }}>({n})</span>
                </button>
              )
            })}
          </div>

          <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
            {filteredDocs.length === 0 ? (
              <div style={{ padding: '14px', textAlign: 'center', fontSize: 12, color: C.textFaint }}>Ingen oppføringer i denne kategorien.</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, tableLayout: 'fixed' }}>
                <thead>
                  <tr style={{ background: C.bg }}>
                    <th style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: C.textMute, fontWeight: 500, borderBottom: `1px solid ${C.border}`, width: 110, position: 'sticky', top: 0, background: C.bg, zIndex: 1 }}>Status</th>
                    <th style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: C.textMute, fontWeight: 500, borderBottom: `1px solid ${C.border}`, position: 'sticky', top: 0, background: C.bg, zIndex: 1 }}>Tittel / Kilde</th>
                    <th style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: C.textMute, fontWeight: 500, borderBottom: `1px solid ${C.border}`, position: 'sticky', top: 0, background: C.bg, zIndex: 1 }}>Detalj</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDocs.map((d, i) => {
                    const palette = d.status === 'new'
                      ? { bg: C.successBg, fg: C.success, icon: '✓', label: 'Ny' }
                      : d.status === 'failed'
                      ? { bg: C.dangerBg,  fg: C.danger,  icon: '✗', label: 'Feilet' }
                      : { bg: C.warnBg,    fg: C.warn,    icon: '~', label: 'Hoppet' }
                    return (
                      <tr key={i} style={{ borderTop: i === 0 ? 'none' : `1px solid ${C.border}` }}>
                        <td style={{ padding: '6px 10px', verticalAlign: 'top' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 6, background: palette.bg, color: palette.fg, fontWeight: 600, fontSize: 11 }}>
                            <span style={{ fontFamily: 'monospace' }}>{palette.icon}</span> {palette.label}
                          </span>
                        </td>
                        <td style={{ padding: '6px 10px', verticalAlign: 'top' }}>
                          <div style={{ color: C.text, fontWeight: 500, wordBreak: 'break-word' }}>
                            {d.tittel || <span style={{ color: C.textFaint, fontStyle: 'italic' }}>uten tittel</span>}
                          </div>
                          {d.kilde && d.kilde !== d.tittel && (
                            <div style={{ color: C.textFaint, fontSize: 11, wordBreak: 'break-all', marginTop: 2 }}>{d.kilde}</div>
                          )}
                        </td>
                        <td style={{ padding: '6px 10px', verticalAlign: 'top', color: d.status === 'failed' ? C.danger : C.textMute, wordBreak: 'break-word' }}>
                          {d.message || (d.status === 'new' ? 'Lagt til' : d.status === 'skipped' ? 'Allerede indeksert' : '—')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </>
  )
}
