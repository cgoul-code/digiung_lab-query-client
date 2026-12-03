import { lockedWhile } from '../theme/styles.js'
import { C } from '../theme/theme.js'

// The admin view is a two-phase flow: a document is first registered in the
// list, and only becomes searchable once the dokumentbank is rebuilt. The
// numbered sections — badge plus a connecting rail down the left — keep that
// order visible instead of leaving it to the help text.
export function StepSection({ step, title, description, action, children, locked, muted }) {
  return (
    <section style={{ marginBottom: 24 }} aria-busy={locked || undefined}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 10, flexWrap: 'wrap', ...lockedWhile(locked) }} inert={locked || undefined} aria-disabled={locked || undefined}>
        <div style={{
          flexShrink: 0, width: 26, height: 26, borderRadius: 999,
          boxSizing: 'border-box',
          // Muted marks a section that stands apart from the numbered sequence.
          background: muted ? C.bg : C.accent, color: muted ? C.textMute : C.onAccent,
          border: muted ? `1px solid ${C.border}` : 'none',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 13, fontWeight: 700, marginTop: 1,
        }}>{step}</div>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: C.text }}>{title}</div>
          <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 3, lineHeight: 1.5, maxWidth: 620 }}>{description}</div>
        </div>
        {action && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{action}</div>}
      </div>
      <div style={{ marginLeft: 12, paddingLeft: 24, borderLeft: `2px solid ${C.border}`, ...lockedWhile(locked) }} inert={locked || undefined} aria-disabled={locked || undefined}>
        {children}
      </div>
    </section>
  )
}
