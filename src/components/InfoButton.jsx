import { useEffect, useRef, useState } from 'react'
import { useNarrow } from '../hooks/useMediaQuery.js'
import { C, metaLabel } from '../theme/theme.js'

// Small "i" button that opens a popover with a longer explanation. Rendered as
// a sibling of the button it belongs to — never nested inside one. Content is
// any combination of intro paragraphs, numbered steps and a closing note.
export function InfoButton({ title, paragraphs = [], steps, footnote, align = 'left' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const narrow = useNarrow()
  // On a phone the popover spans the screen below the button, whatever side of
  // it the button sits on, rather than hang off the edge.
  const [top, setTop] = useState(0)
  const toggle = (e) => {
    setTop(e.currentTarget.getBoundingClientRect().bottom + 8)
    setOpen(p => !p)
  }

  useEffect(() => {
    if (!open) return
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    // Caught before a surrounding dialog sees it, and marked as handled, so
    // Escape closes the popover and leaves the dialog open (useDialog).
    const onEsc = e => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false) } }
    document.addEventListener('mousedown', handler)
    document.addEventListener('keydown', onEsc, true)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('keydown', onEsc, true)
    }
  }, [open])

  return (
    <span ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        onClick={toggle}
        title={`Om ${title}`}
        aria-label={`Om ${title}`}
        aria-expanded={open}
        style={{
          width: narrow ? 28 : 18, height: narrow ? 28 : 18, padding: 0, borderRadius: 99, cursor: 'pointer',
          border: `1px solid ${open ? C.accent : C.border}`,
          background: open ? C.accentBg : 'transparent',
          color: open ? C.accent : C.textFaint,
          fontSize: 11, fontWeight: 700, fontFamily: 'inherit', lineHeight: 1,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        }}
      >i</button>
      {open && (
        <div role="group" aria-label={title} style={{
          zIndex: 200,
          ...(narrow
            ? { position: 'fixed', top, left: 16, right: 16, maxHeight: `calc(100dvh - ${top + 16}px)` }
            : {
                position: 'absolute', top: 'calc(100% + 8px)',
                ...(align === 'right' ? { right: 0 } : { left: 0 }),
                width: steps ? 'min(520px, 88vw)' : 'min(440px, 86vw)',
                maxHeight: '70vh',
              }),
          overflowY: 'auto',
          background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10,
          boxShadow: '0 8px 24px rgba(15,23,42,0.10)', padding: '14px 16px',
          textAlign: 'left', cursor: 'default',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
            <span style={{ ...metaLabel }}>{title}</span>
            <button onClick={() => setOpen(false)} aria-label="Lukk" style={{
              border: 'none', background: 'transparent', cursor: 'pointer',
              color: C.textFaint, fontSize: narrow ? 22 : 16, lineHeight: 1, padding: 0, fontFamily: 'inherit',
              ...(narrow ? { width: 36, height: 36, marginRight: -8 } : null),
            }}>×</button>
          </div>
          {paragraphs.map((p, i) => (
            <p key={i} style={{
              margin: i === 0 ? 0 : '10px 0 0', fontSize: 13, lineHeight: 1.55,
              color: C.textMute, fontWeight: 400,
            }}>{p}</p>
          ))}
          {steps && (
            <ol style={{
              margin: paragraphs.length ? '12px 0 0' : 0, paddingLeft: 20,
              fontSize: 13, lineHeight: 1.55, color: C.textMute,
            }}>
              {steps.map((s, i) => (
                <li key={i} style={{ marginTop: i === 0 ? 0 : 8 }}>
                  <strong style={{ color: C.text, fontWeight: 600 }}>{s.label}</strong>
                  {' — '}{s.text}
                </li>
              ))}
            </ol>
          )}
          {footnote && (
            <div style={{
              marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.border}`,
              fontSize: 12, lineHeight: 1.5, color: C.textFaint,
            }}>{footnote}</div>
          )}
        </div>
      )}
    </span>
  )
}
