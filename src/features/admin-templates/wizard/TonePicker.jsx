import { STRIPE_COLORS } from '../../../content/templateWizard.js'
import { C } from '../../../theme/theme.js'

// Pick the margin-stripe colour for a field (or none). Replaces the old
// "Marker som alvorlig" on/off checkbox with a small swatch row.
export function TonePicker({ value, onChange, showLabel = true }) {
  const current = value === 'danger' ? STRIPE_COLORS[0] : (value || '')
  const swatch = { width: 16, height: 16, borderRadius: 4, cursor: 'pointer', padding: 0, boxSizing: 'border-box' }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: C.textMute }}
      title="Farget strek i margen — for feltet som beskriver risiko eller avvik">
      {showLabel && <span>Strekfarge</span>}
      <button type="button" onClick={() => onChange('')} title="Ingen strek"
        style={{ ...swatch, background: C.surface, color: C.textFaint, fontSize: 11, lineHeight: '12px',
          border: `1px solid ${!current ? C.text : C.border}` }}>∅</button>
      {STRIPE_COLORS.map(c => (
        <button key={c} type="button" onClick={() => onChange(c)} title={c}
          style={{ ...swatch, background: c,
            border: current === c ? `2px solid ${C.text}` : `1px solid ${C.border}` }} />
      ))}
    </span>
  )
}
