import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { C } from '../../../theme/theme.js'

export function WizardStepNav({ step, steps, onStep }) {
  const narrow = useNarrow()
  return (
    <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
      {steps.map((s, i) => {
        const active = i === step
        return (
          <button key={s} onClick={() => onStep(i)} style={{
            padding: '6px 12px', borderRadius: 999, cursor: 'pointer', minHeight: narrow ? 44 : undefined,
            fontSize: 12, fontFamily: 'inherit', fontWeight: active ? 600 : 500,
            border: `1px solid ${active ? C.accent : C.border}`,
            background: active ? C.accentBg : C.surface,
            color: active ? C.accent : C.textMute,
          }}>{i + 1}. {s}</button>
        )
      })}
    </div>
  )
}
