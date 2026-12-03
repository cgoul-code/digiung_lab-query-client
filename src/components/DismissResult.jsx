import { useNarrow } from '../hooks/useMediaQuery.js'
import { tapTarget } from '../theme/styles.js'
import { C } from '../theme/theme.js'

// Only clears the screen: the run is in the samtalelogg either way. Hidden
// while a run streams — leaving it half-done is what «Avbryt» is for.
export function DismissResult({ onDismiss }) {
  const narrow = useNarrow()
  if (!onDismiss) return null
  return (
    <button
      onClick={onDismiss}
      title="Fjern resultatet fra visningen — analysen ligger fortsatt i samtaleloggen"
      aria-label="Fjern resultatet fra visningen"
      style={{
        marginLeft: 'auto', border: `1px solid ${C.border}`, background: C.bg,
        color: C.textMute, borderRadius: 6, width: 24, height: 24,
        fontSize: 15, lineHeight: 1, cursor: 'pointer', padding: 0, flexShrink: 0, ...tapTarget(narrow),
      }}>×</button>
  )
}
