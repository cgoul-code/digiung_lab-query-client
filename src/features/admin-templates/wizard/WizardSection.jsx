import { C } from '../../../theme/theme.js'

// Each editing block is its own titled card: a header band (title + hint on the
// tinted ground) over a white body, so the sections read as clearly separate
// units instead of running together down one column.
export function WizardSection({ title, hint, children }) {
  return (
    <div style={{
      marginBottom: 14, borderRadius: 12, border: `1px solid ${C.border}`,
      background: C.surface, boxShadow: '0 1px 2px rgba(15,23,42,0.04)', overflow: 'hidden',
    }}>
      <div style={{ padding: '10px 16px', background: C.bg, borderBottom: `1px solid ${C.border}` }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: C.text }}>{title}</div>
        {hint && <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.55, marginTop: 3, maxWidth: 640 }}>{hint}</div>}
      </div>
      <div style={{ padding: '14px 16px' }}>{children}</div>
    </div>
  )
}
