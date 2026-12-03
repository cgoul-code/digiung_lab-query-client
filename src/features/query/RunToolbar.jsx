import { SectionToggle } from '../../components/SectionToggle.jsx'
import { lockedWhile } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// The drawer toggles under the question, and the run's status beside them.
export function RunToolbar({ loading, filtersOpen, setFiltersOpen, activeCount, advancedOpen, setAdvancedOpen, promptsOpen, setPromptsOpen, status, statusRef, statusErr }) {
  return (
    <div style={{ display: 'flex', gap: 18, marginTop: 14, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
        <SectionToggle open={filtersOpen} onToggle={() => setFiltersOpen(p => !p)} label="Filtre" badge={activeCount} controls="run-filters" />
        <SectionToggle open={advancedOpen} onToggle={() => setAdvancedOpen(p => !p)} label="Analysedybde" controls="run-depth" />
        <SectionToggle open={promptsOpen} onToggle={() => setPromptsOpen(p => !p)} label="Se instruksjonene" controls="run-prompts" />
      </div>
      {/* Outside the locked area: run progress and errors must stay
          readable for screen readers while a run is active. */}
      {status && (
        <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" style={{
          marginLeft: 'auto',
          fontSize: 12,
          color: statusErr ? C.danger : C.textMute,
          background: statusErr ? C.dangerBg : C.bg,
          padding: '4px 10px', borderRadius: 6,
          border: `1px solid ${statusErr ? C.danger : C.border}`,
          maxWidth: 480, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {status}
        </div>
      )}
    </div>
  )
}
