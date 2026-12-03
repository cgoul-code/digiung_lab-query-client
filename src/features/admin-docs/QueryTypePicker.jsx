import { QUERY_TYPES } from '../../lib/registry.js'
import { C } from '../../theme/theme.js'

export function QueryTypePicker({ selected, onToggle }) {
  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg, marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: `1px solid ${C.border}` }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: C.textMute }}>
          Analyser ({selected.size}/{QUERY_TYPES.length} valgt)
        </span>
      </div>
      <div style={{ padding: 6 }}>
        {QUERY_TYPES.map(qt => {
          const on = selected.has(qt.key)
          return (
            <label key={qt.key} style={{
              display: 'flex', alignItems: 'flex-start', gap: 8, padding: '6px 8px', borderRadius: 6,
              cursor: 'pointer', background: on ? C.accentBg : 'transparent',
            }}>
              <input type="checkbox" checked={on} onChange={() => onToggle(qt.key)} style={{ marginTop: 2 }} />
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ fontSize: 13, color: C.text }}>{qt.label}</span>
                {qt.description && (
                  <span style={{ display: 'block', fontSize: 11, color: C.textFaint }}>{qt.description}</span>
                )}
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
