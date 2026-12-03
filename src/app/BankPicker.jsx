import { lockedWhile, tapTarget } from '../theme/styles.js'
import { C } from '../theme/theme.js'

// The dokumentbank select. In the top bar on wide screens; on phones it sits
// at the top of the page instead, full width, so the bar keeps room for the
// name and the settings button.
export function BankPicker({ indexes, loading, selectedIndex, selectedIndexRef, setSelectedIndex, setQueryType, bankLabels, narrow }) {
  if (!indexes.length) return null
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: narrow ? 8 : 6, minWidth: 0,
      ...(narrow ? { marginBottom: 16 } : null),
      ...lockedWhile(loading),
    }} inert={loading || undefined} aria-disabled={loading || undefined}>
      <span aria-hidden="true" style={{ fontSize: 12, color: narrow ? C.textMute : C.textFaint, flexShrink: 0 }}>
        Dokumentbank:
      </span>
      <select
        aria-label="Dokumentbank"
        value={selectedIndex}
        disabled={loading}
        onChange={e => {
          selectedIndexRef.current = e.target.value
          setSelectedIndex(e.target.value)
          // Switching index always proposes "Fri dybdeanalyse" first.
          setQueryType('free')
        }}
        style={{
          padding: '6px 10px', fontSize: 13, fontFamily: 'inherit',
          border: `1px solid ${C.border}`, borderRadius: 8,
          background: C.surface, color: C.text, cursor: 'pointer',
          ...(narrow ? { flex: 1, minWidth: 0, ...tapTarget(true) } : null),
        }}>
        {indexes.map(name => <option key={name} value={name}>{bankLabels[name] || name}</option>)}
      </select>
    </div>
  )
}
