import { PARAM_INFO } from '../../content/copy.js'
import { lockedWhile } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'
import { ActiveFilterTags } from './ActiveFilterTags.jsx'
import { FilterPanel } from './FilterPanel.jsx'
import { ParamSlider } from './ParamSlider.jsx'

// The Filtre and Analysedybde drawers under the question.
export function RunSettingsDrawers({ loading, optionsErr, filtersOpen, draft, handleDraftChange, applyFilters, clearFilters, cascadingOptions, entries, activeFilters, removeValue, advancedOpen, queryType, nPersonas, setNPersonas, chunksPerDoc, setChunksPerDoc }) {
  return (
    <div style={lockedWhile(loading) || undefined} inert={loading || undefined} aria-disabled={loading || undefined}>
    {/* Filters drawer */}
    {optionsErr && <div style={{ fontSize: 12, color: C.danger, marginTop: 6 }}>{optionsErr}</div>}
    {filtersOpen && (
      <div id="run-filters">
      <FilterPanel
        draft={draft}
        onChangeDraft={handleDraftChange}
        onApply={applyFilters}
        onClear={clearFilters}
        options={cascadingOptions}
        entries={entries}
      />
      </div>
    )}
    <ActiveFilterTags filters={activeFilters} onRemoveValue={removeValue} />

    {/* Analysedybde drawer */}
    {advancedOpen && (
      <div id="run-depth" style={{ marginTop: 14, padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
          {queryType === 'personas' && (
            <ParamSlider label="Antall personas" min={1} max={8} step={1} value={nPersonas} onChange={setNPersonas} format={v => v} />
          )}
          <ParamSlider label="Chunks per doc" min={1} max={16} step={1} value={chunksPerDoc} onChange={setChunksPerDoc} format={v => v} info={PARAM_INFO.chunks_per_doc} />
        </div>
      </div>
    )}
    </div>
  )
}
