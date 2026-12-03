import { useNarrow } from '../../hooks/useMediaQuery.js'
import { C, card } from '../../theme/theme.js'

// Before the first run. The example questions live behind «Eksempler» next to
// the run button, so this only points there.
export function EmptyState() {
  const narrow = useNarrow()
  return (
    <div style={{ ...card, padding: narrow ? '1.25rem 1rem' : '2rem 1.75rem', textAlign: 'center' }}>
      <div style={{ fontSize: 15, color: C.text, fontWeight: 600, marginBottom: 6 }}>
        Klar til å analysere på tvers av dokumentene
      </div>
      <div style={{ fontSize: 13, color: C.textMute }}>
        Skriv et spørsmål over, eller velg et under «Eksempler».
      </div>
    </div>
  )
}
