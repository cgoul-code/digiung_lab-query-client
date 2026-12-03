import { useEffect, useRef, useState } from 'react'
import { useNarrow } from '../hooks/useMediaQuery.js'
import { C } from '../theme/theme.js'

export function MultiSelect({ label, options = [], selected, onChange, meta, wide }) {
  const [open, setOpen] = useState(false)
  // On a phone the list is as wide as its field, never wider than the screen.
  const narrow = useNarrow()
  const roomy = wide && !narrow
  const ref = useRef(null)
  const count = selected.length
  const toggle = val => onChange(selected.includes(val) ? selected.filter(v => v !== val) : [...selected, val])

  useEffect(() => {
    if (!open) return
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <label style={{ fontSize: 11, color: C.textMute, display: 'block', marginBottom: 4, fontWeight: 500 }}>{label}</label>
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(p => !p)} style={{
        width: '100%', padding: '8px 10px', minHeight: narrow ? 44 : undefined, border: `1px solid ${C.border}`, borderRadius: 8,
        background: C.surface, textAlign: 'left', cursor: 'pointer', fontSize: 13,
        color: count ? C.text : C.textFaint, display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <span>{count ? `${count} valgt` : '— alle —'}</span>
        <span style={{ fontSize: 10, color: C.textFaint }}>{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, zIndex: 200,
          ...(roomy ? { minWidth: 560, maxWidth: 'min(720px, 90vw)' } : { right: 0 }),
          background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10,
          boxShadow: '0 8px 24px rgba(15,23,42,0.10)', maxHeight: 320, overflowY: 'auto', marginTop: 4,
        }}>
          {count > 0 && (
            <button type="button" onClick={() => { onChange([]); setOpen(false) }}
              style={{
                display: 'block', width: '100%', textAlign: 'left', border: 'none', background: 'transparent',
                fontFamily: 'inherit', padding: narrow ? '14px 12px' : '8px 12px', fontSize: 12, color: C.textMute, cursor: 'pointer',
                borderBottom: `1px solid ${C.border}`,
              }}>
              Fjern alle valg
            </button>
          )}
          {options.map(opt => {
            const sub = meta ? meta(opt) : null
            return (
              <label key={opt} style={{
                display: 'flex', alignItems: 'flex-start', gap: 8, padding: narrow ? '12px' : '8px 12px',
                cursor: 'pointer', fontSize: 13,
                background: selected.includes(opt) ? C.accentBg : 'transparent',
              }}>
                <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)}
                  style={{ accentColor: C.accent, marginTop: 3 }} />
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                  <span style={{ color: C.text }}>{opt}</span>
                  {sub && <span style={{ fontSize: 11, color: C.textFaint, marginTop: 2 }}>{sub}</span>}
                </div>
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}
