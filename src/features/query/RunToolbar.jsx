import { SectionToggle } from '../../components/SectionToggle.jsx'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { lockedWhile } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// The drawer toggles under the question, and the run's status beside them.
// On a phone the toggles get a full touch height, and the status wraps onto
// its own lines instead of being cut off.
export function RunToolbar({ loading, filtersOpen, setFiltersOpen, activeCount, advancedOpen, setAdvancedOpen, promptsOpen, setPromptsOpen, status, statusRef, statusErr }) {
  const narrow = useNarrow()
  const tall = narrow ? { minHeight: 44 } : undefined
  return (
    <div style={{ display: 'flex', gap: narrow ? '0 18px' : 18, marginTop: narrow ? 6 : 14, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', gap: narrow ? '0 18px' : 18, flexWrap: 'wrap', ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
        <SectionToggle open={filtersOpen} onToggle={() => setFiltersOpen(p => !p)} label="Filtre" badge={activeCount} controls="run-filters" style={tall} />
        <SectionToggle open={advancedOpen} onToggle={() => setAdvancedOpen(p => !p)} label="Analysedybde" controls="run-depth" style={tall} />
        <SectionToggle open={promptsOpen} onToggle={() => setPromptsOpen(p => !p)} label="Se instruksjonene" controls="run-prompts" style={tall} />
      </div>
      {/* Outside the locked area: run progress and errors must stay
          readable for screen readers while a run is active. */}
      {status && (
        <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" style={{
          marginLeft: narrow ? 0 : 'auto', marginTop: narrow ? 6 : 0,
          fontSize: 12,
          color: statusErr ? C.danger : C.textMute,
          background: statusErr ? C.dangerBg : C.bg,
          padding: '4px 10px', borderRadius: 6,
          border: `1px solid ${statusErr ? C.danger : C.border}`,
          ...(narrow
            ? { width: '100%', lineHeight: 1.45 }
            : { maxWidth: 480, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }),
        }}>
          {status}
        </div>
      )}
    </div>
  )
}
