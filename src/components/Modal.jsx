import { useEffect, useRef, useState } from 'react'
import { C, card } from '../theme/theme.js'

// Modal shell shared by the settings panel and the entry editor: a backdrop
// that closes on click, Escape to dismiss, and a scroll lock on the page behind
// so the overlay is the only thing that moves.
export function Modal({ open, onClose, title, subtitle, width = 480, children }) {
  const dialogRef = useRef(null)
  const [expanded, setExpanded] = useState(false)

  // Each open starts at the default size — an expanded dialog left over from a
  // previous row is disorienting when a small one is expected. Adjusted during
  // render rather than in an effect, which would cost a second render pass.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) setExpanded(false)
  }

  // Escape closes. `onClose` is usually written inline by the caller, so its
  // identity changes on every render of that caller — this effect re-runs
  // constantly and must therefore do nothing but swap the listener.
  useEffect(() => {
    if (!open) return
    const onEsc = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onEsc)
    return () => document.removeEventListener('keydown', onEsc)
  }, [open, onClose])

  // Once per open: lock the page behind the dialog and put focus in it. Kept
  // apart from the listener above, since re-running this while typing pulls
  // focus out of the field one character at a time.
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    return () => { document.body.style.overflow = prevOverflow }
  }, [open])

  if (!open) return null

  return (
    <div
      // Only a press that both starts and ends on the backdrop closes — dragging
      // a text selection out of the dialog shouldn't dismiss it.
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 400,
        background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(2px)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        padding: expanded ? 16 : '8vh 16px 16px',
      }}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={{
          ...card,
          padding: '1.25rem 1.5rem', outline: 'none', textAlign: 'left',
          boxShadow: '0 18px 48px rgba(15,23,42,0.24)',
          // Expanded fills the viewport; otherwise the corner handle drags it to
          // any size the content needs. `resize` needs a non-visible overflow.
          overflow: 'auto',
          ...(expanded
            ? { width: '100%', maxWidth: 'none', height: '100%', maxHeight: 'none' }
            : {
                width: `min(${width}px, 100%)`, maxHeight: '84vh',
                resize: 'both', minWidth: 320, minHeight: 200,
              }),
        }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 18 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 600, color: C.text }}>{title}</div>
            {subtitle && (
              <div style={{ fontSize: 12, color: C.textFaint, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={subtitle}>{subtitle}</div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
            <button
              onClick={() => setExpanded(v => !v)}
              aria-label={expanded ? 'Gjenopprett størrelse' : 'Utvid til hele vinduet'}
              title={expanded ? 'Gjenopprett størrelse' : 'Utvid til hele vinduet'}
              style={{
                border: 'none', background: 'transparent', cursor: 'pointer',
                color: C.textFaint, padding: '2px 4px', lineHeight: 0, fontFamily: 'inherit',
              }}>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none"
                stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                {expanded
                  ? <><path d="M2 6h4V2" /><path d="M14 10h-4v4" /></>
                  : <><path d="M6 2H2v4" /><path d="M10 14h4v-4" /></>}
              </svg>
            </button>
            <button onClick={onClose} aria-label="Lukk" title="Lukk" style={{
              border: 'none', background: 'transparent', cursor: 'pointer',
              color: C.textFaint, fontSize: 20, lineHeight: 1, padding: 0, fontFamily: 'inherit',
            }}>×</button>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}
