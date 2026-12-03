import { examplesFor } from '../../lib/registry.js'
import { C, card } from '../../theme/theme.js'

export function EmptyState({ indexName, onPick }) {
  const examples = examplesFor(indexName)
  return (
    <div style={{ ...card, padding: '2rem 1.75rem', textAlign: 'center' }}>
      <div style={{ fontSize: 15, color: C.text, fontWeight: 600, marginBottom: 6 }}>
        Klar til å analysere på tvers av dokumentene
      </div>
      <div style={{ fontSize: 13, color: C.textMute, marginBottom: 18 }}>
        Skriv et spørsmål over, eller prøv et av disse
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 560, margin: '0 auto' }}>
        {examples.map((q, i) => (
          <button key={i} onClick={() => onPick(q)} style={{
            padding: '10px 14px', fontSize: 13, textAlign: 'left',
            background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8,
            color: C.text, cursor: 'pointer', fontFamily: 'inherit',
          }}>{q}</button>
        ))}
      </div>
    </div>
  )
}
