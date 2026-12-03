import { C, figure } from '../theme/theme.js'
import { Chevron } from './icons.jsx'

export function SectionToggle({ open, onToggle, label, badge }) {
  return (
    <div
      onClick={onToggle}
      onMouseDown={e => e.stopPropagation()}
      style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', width: 'fit-content' }}
    >
      <Chevron open={open} />
      <span style={{ fontSize: 13, color: C.textMute, fontWeight: 500 }}>{label}</span>
      {badge != null && badge > 0 && (
        <span style={{ ...figure, fontSize: 12, color: C.accent }}>{badge}</span>
      )}
    </div>
  )
}
