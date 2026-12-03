import { C } from '../theme/theme.js'

export function Tag({ tone = 'neutral', children }) {
  const palette = {
    neutral: { bg: C.raised, color: C.textMute },
    accent:  { bg: C.accentBg,  color: C.accent },
    success: { bg: C.successBg, color: C.success },
    warn:    { bg: C.warnBg,    color: C.warn },
  }[tone] || { bg: C.raised, color: C.textMute }
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', padding: '2px 8px',
      borderRadius: 6, fontSize: 12, fontWeight: 500,
      background: palette.bg, color: palette.color,
    }}>{children}</span>
  )
}
