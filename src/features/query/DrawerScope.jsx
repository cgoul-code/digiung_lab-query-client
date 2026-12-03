import { C } from '../../theme/theme.js'

// The line at the top of an open drawer saying what it applies to: the
// analysemal or the skill the next run uses.
export function DrawerScope({ skillLabel, templateLabel }) {
  return (
    <div style={{ fontSize: 12, color: C.textFaint, marginBottom: 10 }}>
      {skillLabel != null
        ? <>Gjelder skillen <span style={{ color: C.textMute, fontWeight: 500 }}>«{skillLabel}»</span></>
        : <>Gjelder analysemalen <span style={{ color: C.textMute, fontWeight: 500 }}>«{templateLabel}»</span></>}
    </div>
  )
}
