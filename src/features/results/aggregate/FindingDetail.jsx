import { normTitle } from '../../../lib/findings.js'
import { C } from '../../../theme/theme.js'
import { FindingSource } from './FindingSource.jsx'

// One finding with the documents behind it. Grouping by finding rather than by
// document puts a claim next to its evidence, instead of leaving the reader to
// reassemble it from every document section in turn.
export function FindingDetail({ item, byTitle, spec }) {
  const sources = item.sources || []
  return (
    <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14, marginTop: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6, color: C.text }}>{item.label}</div>
      {(item.beskrivelse || item.description) && (
        <div style={{ fontSize: 14, color: C.textMute, lineHeight: 1.65, marginBottom: 4 }}>
          {item.beskrivelse || item.description}
        </div>
      )}
      {sources.length === 0
        ? <div style={{ fontSize: 12.5, color: C.textFaint, fontStyle: 'italic', marginTop: 8 }}>Ingen kilder er registrert for dette funnet.</div>
        : sources.map((s, i) => (
            <FindingSource key={i} source={s} spec={spec}
              entry={byTitle.get(normTitle(typeof s === 'object' ? s.tittel : s))} />
          ))}
    </div>
  )
}
