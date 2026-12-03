import { AnalysisIcon, SkillIcon } from '../../components/icons.jsx'
import { C } from '../../theme/theme.js'

// The line at the top of an open drawer saying what it applies to: the
// analysemal or the skill the next run uses.
export function DrawerScope({ skillLabel, templateLabel }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: C.textFaint, marginBottom: 10 }}>
      {skillLabel != null ? <SkillIcon size={13} /> : <AnalysisIcon size={13} />}
      <span>
      {skillLabel != null
        ? <>Gjelder skillen <span style={{ color: C.textMute, fontWeight: 500 }}>«{skillLabel}»</span></>
        : <>Gjelder analysemalen <span style={{ color: C.textMute, fontWeight: 500 }}>«{templateLabel}»</span></>}
      </span>
    </div>
  )
}
