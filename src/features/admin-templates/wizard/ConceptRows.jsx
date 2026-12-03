import { btn, inp } from '../../../theme/styles.js'
import { RowShell } from './RowShell.jsx'
import { WizardArea } from './WizardArea.jsx'

// The concepts the analysis must keep apart — the part of the risk template that
// does the most work, since most confusion in an answer is two of these merged.
export function ConceptRows({ rows, onChange }) {
  const set = (i, patch) => onChange(rows.map((r, j) => j === i ? { ...r, ...patch } : r))
  const move = (i, d) => {
    const j = i + d
    if (j < 0 || j >= rows.length) return
    const next = [...rows]; [next[i], next[j]] = [next[j], next[i]]; onChange(next)
  }
  return (
    <div>
      {rows.map((row, i) => (
        <RowShell key={i}
          title={(row.term || '').trim() || `Begrep ${i + 1}`}
          onRemove={() => onChange(rows.filter((_, j) => j !== i))}
          onUp={() => move(i, -1)} onDown={() => move(i, 1)}>
          <input value={row.term} onChange={e => set(i, { term: e.target.value })}
            placeholder="Begrep, f.eks. Driver" style={{ ...inp.text, marginBottom: 6, fontWeight: 600 }} />
          <WizardArea value={row.definisjon} onChange={e => set(i, { definisjon: e.target.value })}
            placeholder="Hva begrepet betyr — og gjerne hva det ikke er" minHeight={52} />
        </RowShell>
      ))}
      <button onClick={() => onChange([...rows, { term: '', definisjon: '' }])} style={btn.ghost}>
        + Legg til begrep
      </button>
    </div>
  )
}
