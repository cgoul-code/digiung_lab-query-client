import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { C } from '../../../theme/theme.js'

// One row of a repeatable list, with the room its own controls need.
// A card per concept: a term and a definition are too long for a table row, so
// these keep a box each with the move and remove buttons in its header.
export function RowShell({ children, title, onRemove, onUp, onDown }) {
  const narrow = useNarrow()
  const mini = {
    border: `1px solid ${C.border}`, background: C.surface, color: C.textMute,
    borderRadius: 6, width: narrow ? 36 : 24, height: narrow ? 36 : 24, cursor: 'pointer', fontSize: 12, lineHeight: 1, padding: 0,
  }
  return (
    <div style={{
      border: `1px solid ${C.border}`, borderRadius: 10, background: C.surface,
      padding: '8px 10px 10px', marginBottom: 10,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <span style={{
          flex: 1, minWidth: 0, fontSize: 11, fontWeight: 600, letterSpacing: '.06em',
          textTransform: 'uppercase', color: C.textFaint,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>{title}</span>
        <button onClick={onUp} title="Flytt opp" style={mini}>↑</button>
        <button onClick={onDown} title="Flytt ned" style={mini}>↓</button>
        {onRemove && <button onClick={onRemove} title="Fjern" style={{ ...mini, color: C.danger }}>×</button>}
      </div>
      {children}
    </div>
  )
}
