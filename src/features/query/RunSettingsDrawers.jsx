import { PARAM_INFO } from '../../content/copy.js'
import { queryTypeLabel } from '../../lib/registry.js'
import { lockedWhile } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'
import { SKILL_TOP_K_MAX } from '../../hooks/useSkillTopK.js'
import { ActiveFilterTags } from './ActiveFilterTags.jsx'
import { DrawerScope } from './DrawerScope.jsx'
import { FilterPanel } from './FilterPanel.jsx'
import { ParamSlider } from './ParamSlider.jsx'

// The Filtre and Analysedybde drawers under the question. Analysedybde holds
// the settings of what the next run uses: the active skill's number of
// passages, or else the analysemal's sliders.
export function RunSettingsDrawers({ loading, optionsErr, filtersOpen, draft, handleDraftChange, applyFilters, clearFilters, cascadingOptions, entries, activeFilters, removeValue, advancedOpen, queryType, nPersonas, setNPersonas, chunksPerDoc, setChunksPerDoc, activeSkill, skill, skillTopK, setSkillTopK }) {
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
        <DrawerScope
          skillLabel={activeSkill ? (skill?.label || activeSkill) : null}
          templateLabel={queryTypeLabel(queryType) || queryType}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>
          {activeSkill ? (
            <ParamSlider label="Antall utdrag" min={1} max={SKILL_TOP_K_MAX} step={1} value={skillTopK} onChange={setSkillTopK} format={v => v} info={PARAM_INFO.skill_top_k} />
          ) : (<>
            {queryType === 'personas' && (
              <ParamSlider label="Antall personas" min={1} max={8} step={1} value={nPersonas} onChange={setNPersonas} format={v => v} />
            )}
            <ParamSlider label="Chunks per doc" min={1} max={16} step={1} value={chunksPerDoc} onChange={setChunksPerDoc} format={v => v} info={PARAM_INFO.chunks_per_doc} />
          </>)}
        </div>
      </div>
    )}
    </div>
  )
}
