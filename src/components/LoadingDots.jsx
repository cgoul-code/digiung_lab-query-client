import { useEffect, useState } from 'react'

export function LoadingDots() {
  const [dots, setDots] = useState(1)
  useEffect(() => {
    const id = setInterval(() => setDots(d => d >= 3 ? 1 : d + 1), 420)
    return () => clearInterval(id)
  }, [])
  return <span style={{ letterSpacing: 1 }}>{'•'.repeat(dots)}<span style={{ opacity: 0 }}>{'•'.repeat(3 - dots)}</span></span>
}
