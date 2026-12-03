import { C, metaLabel } from '../../../theme/theme.js'

// ── Structured analysis rendering ─────────────────────────────────────────────
// Strategisk risiko and every template built in the veiviseren answer in a shape
// they declare themselves. These components draw whatever the declaration says,
// in the order it says it — so a new template renders without any code here
// learning its field names.

export function LabeledList({ label, values, tint }) {
  const vals = (values || []).filter(v => String(v).trim())
  if (!vals.length) return null
  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ ...metaLabel, marginBottom: 6 }}>{label}</div>
      {vals.map((v, i) => (
        <div key={i} style={{ fontSize: 13, color: C.textMute, paddingLeft: 12, borderLeft: `2px solid ${tint || C.accentSoft}`, marginBottom: 4, lineHeight: 1.5 }}>{v}</div>
      ))}
    </div>
  )
}
