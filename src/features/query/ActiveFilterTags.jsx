import { FILTER_FIELDS } from '../../content/fields.js'
import { C } from '../../theme/theme.js'

export function ActiveFilterTags({ filters, onRemoveValue }) {
  const entries = Object.entries(filters).filter(([, v]) => v && v.length > 0)
  if (!entries.length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
      {entries.flatMap(([key, values]) =>
        values.map(val => (
          <span key={`${key}:${val}`} style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            padding: '3px 4px 3px 10px', borderRadius: 6,
            fontSize: 12, fontWeight: 500, background: C.accentBg, color: C.accent,
            border: `1px solid ${C.accentSoft}`,
          }}>
            <span style={{ color: C.textMute, fontWeight: 400, marginRight: 2 }}>
              {FILTER_FIELDS.find(f => f.key === key)?.label ?? key}:
            </span>
            <strong>{val}</strong>
            <button onClick={() => onRemoveValue(key, val)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.accent, fontSize: 16, lineHeight: 1, padding: '0 4px' }}>×</button>
          </span>
        ))
      )}
    </div>
  )
}
