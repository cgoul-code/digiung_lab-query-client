import { InfoButton } from '../../components/InfoButton.jsx'
import { C } from '../../theme/theme.js'

export function ParamSlider({ label, min, max, step, value, onChange, format, info }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: C.textMute }}>
      <span style={{ minWidth: 110, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <label>{label}</label>
        {info && <InfoButton title={label} paragraphs={info} />}
      </span>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(step < 1 ? parseFloat(e.target.value) : parseInt(e.target.value))}
        style={{ width: 120, accentColor: C.accent }} />
      <span style={{ fontWeight: 600, minWidth: 36, color: C.text, fontSize: 13 }}>{format(value)}</span>
    </div>
  )
}
