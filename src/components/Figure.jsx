import { C, figure } from '../theme/theme.js'

// Coverage is the whole claim the tool makes, so it is set as a figure rather
// than as a line of grey meta text under the question.
export function Figure({ value, label, accent = false }) {
  return (
    <div>
      <div style={{ ...figure, fontSize: 28, lineHeight: 1.1, fontWeight: 500, color: accent ? C.accent : C.text }}>{value}</div>
      <div style={{ fontSize: 12, color: C.textMute, marginTop: 2 }}>{label}</div>
    </div>
  )
}
