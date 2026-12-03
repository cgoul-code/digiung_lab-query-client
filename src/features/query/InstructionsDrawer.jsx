import { queryTypeLabel } from '../../lib/registry.js'
import { C } from '../../theme/theme.js'
import { DrawerScope } from './DrawerScope.jsx'
import { PromptsViewer } from './PromptsViewer.jsx'
import { SkillPromptsViewer } from './SkillPromptsViewer.jsx'

// The «Se instruksjonene» drawer: the instructions of what the next run uses —
// the active skill, or else the selected analysemal. Read-only, so it is not
// locked during a run.
export function InstructionsDrawer({ open, activeSkill, skill, queryType, queryTypeDefs }) {
  if (!open) return null
  return (
    <div id="run-prompts" style={{ marginTop: 14, padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10 }}>
      <DrawerScope
        skillLabel={activeSkill ? (skill?.label || activeSkill) : null}
        templateLabel={queryTypeLabel(queryType) || queryType}
      />
      {activeSkill
        ? <SkillPromptsViewer skill={skill} />
        : <PromptsViewer queryType={queryType} defs={queryTypeDefs} />}
    </div>
  )
}
