import { useId } from 'react'
import { InfoButton } from '../../components/InfoButton.jsx'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { C } from '../../theme/theme.js'

export function ParamSlider({ label, min, max, step, value, onChange, format, info }) {
  const narrow = useNarrow()
  const id = useId()
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, fontSize: 13, color: C.textMute, minHeight: narrow ? 44 : undefined }}>
      <span style={{ minWidth: 110, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <label htmlFor={id}>{label}</label>
        {info && <InfoButton title={label} paragraphs={info} />}
      </span>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(step < 1 ? parseFloat(e.target.value) : parseInt(e.target.value))}
        style={{ width: narrow ? 'auto' : 120, flex: narrow ? 1 : undefined, minWidth: 0, minHeight: narrow ? 44 : undefined, accentColor: C.accent }} />
      <span style={{ fontWeight: 600, minWidth: 36, color: C.text, fontSize: 13 }}>{format(value)}</span>
    </div>
  )
}
