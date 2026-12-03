import { useEffect, useState } from 'react'
import { C } from '../theme/theme.js'
import { LoadingDots } from './LoadingDots.jsx'

// A wait long enough to look broken deserves an explanation. The elapsed
// counter shows something is still happening, and after a few seconds the
// likely reason is named rather than left to guesswork.
export function ListLoading() {
  const [secs, setSecs] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setSecs(s => s + 1), 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div style={{ padding: '1.75rem 1.5rem', textAlign: 'center' }}>
      <div style={{ fontSize: 14, color: C.text, fontWeight: 600, display: 'inline-flex', alignItems: 'center' }}>
        Henter dokumentlisten<LoadingDots />
      </div>
      {secs >= 3 && (
        <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 8, lineHeight: 1.6, maxWidth: 460, margin: '8px auto 0' }}>
          {secs}s. Rett etter en bygging laster serveren fortsatt opp dokumentbanken,
          og listen må vente på tur. Den kommer så snart opplastingen er ferdig.
        </div>
      )}
    </div>
  )
}
