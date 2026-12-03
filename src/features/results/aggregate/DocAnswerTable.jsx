import { C } from '../../../theme/theme.js'

// One document's answer, field by field. Read-only: this is what the model
// returned, and the table only decides how it is laid out.
export function DocAnswerTable({ rows }) {
  if (!rows.length) return null
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: 'minmax(110px, 0.7fr) minmax(0, 3fr)',
      border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden', marginBottom: 8,
    }}>
      {rows.map((r, i) => (
        <div key={r.key} style={{ display: 'contents' }}>
          <div style={{
            padding: '7px 10px', background: C.bg, fontSize: 12, fontWeight: 600, color: C.text,
            borderTop: i === 0 ? 'none' : `1px solid ${C.border}`,
          }}>{r.label}</div>
          <div style={{
            padding: '7px 10px', borderTop: i === 0 ? 'none' : `1px solid ${C.border}`,
            borderLeft: `3px solid ${r.tint || 'transparent'}`,
          }}>
            {r.values.map((v, j) => (
              <div key={j} style={{
                fontSize: 13, color: C.textMute, lineHeight: 1.5,
                marginBottom: j === r.values.length - 1 ? 0 : 4,
              }}>{v}</div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
