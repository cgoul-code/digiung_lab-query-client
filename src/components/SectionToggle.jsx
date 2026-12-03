import { C, figure } from '../theme/theme.js'
import { Chevron } from './icons.jsx'

// A fold-out header: a real button, so Tab reaches it, Enter and Space open it
// and screen readers hear «skjult»/«utvidet». `controls` is the id of the
// region it opens; the caller renders that region with the same id.
export function SectionToggle({ open, onToggle, label, badge, controls, labelStyle, style }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      onMouseDown={e => e.stopPropagation()}
      style={{
        display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', width: 'fit-content',
        border: 'none', background: 'transparent', padding: 0, margin: 0, font: 'inherit', color: 'inherit',
        textAlign: 'left', borderRadius: 4, ...style,
      }}
    >
      <Chevron open={open} />
      <span style={labelStyle || { fontSize: 13, color: C.textMute, fontWeight: 500 }}>{label}</span>
      {badge != null && badge > 0 && (
        <span style={{ ...figure, fontSize: 12, color: C.accent }}>{badge}</span>
      )}
    </button>
  )
}
