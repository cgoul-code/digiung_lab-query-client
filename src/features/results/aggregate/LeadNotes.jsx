import { C } from '../../../theme/theme.js'

// The assessments a template places before a document's lists. One reads as a
// line of its own; with several, each needs its label to be told apart.
export function LeadNotes({ notes, values, fontSize, gap }) {
  if (!notes.length) return null
  const labelled = notes.length > 1
  return notes.map(f => (
    <div key={f.key} style={{ fontSize, color: C.textMute, marginBottom: gap, fontStyle: 'italic' }}>
      {labelled && <span style={{ fontWeight: 600, fontStyle: 'normal' }}>{f.label}: </span>}
      {values[f.key]}
    </div>
  ))
}
