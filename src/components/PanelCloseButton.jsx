import { useNarrow } from '../hooks/useMediaQuery.js'
import { C } from '../theme/theme.js'

// The «×» in the corner of the admin panels: 28 px on a desk, 44 px on a phone.
export function PanelCloseButton({ onClick, disabled }) {
  const narrow = useNarrow()
  const size = narrow ? 44 : 28
  return (
    <button onClick={onClick} title="Lukk" aria-label="Lukk" disabled={disabled} style={{
      border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
      borderRadius: 8, width: size, height: size, fontSize: narrow ? 22 : 17, lineHeight: 1,
      flexShrink: 0, cursor: disabled ? 'not-allowed' : 'pointer',
      opacity: disabled ? 0.4 : 1,
    }}>×</button>
  )
}
