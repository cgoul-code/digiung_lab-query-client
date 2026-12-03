import { useEffect, useRef, useState } from 'react'
import { useDialog } from '../hooks/useDialog.js'
import { useNarrow } from '../hooks/useMediaQuery.js'
import { C, card } from '../theme/theme.js'

// Modal shell shared by the settings panel and the entry editor: a backdrop
// that closes on click, Escape to dismiss, focus kept inside and handed back
// to the opener (useDialog), and a scroll lock on the page behind so the
// overlay is the only thing that moves.
export function Modal({ open, onClose, title, subtitle, width = 480, children }) {
  const dialogRef = useRef(null)
  const [expanded, setExpanded] = useState(false)
  // On a phone every dialog fills the screen: no resize handle, no expand
  // button, and its height follows the visible area (dvh), so the on-screen
  // keyboard doesn't hide the buttons at the bottom.
  const narrow = useNarrow()
  const full = expanded || narrow

  // Each open starts at the default size — an expanded dialog left over from a
  // previous row is disorienting when a small one is expected. Adjusted during
  // render rather than in an effect, which would cost a second render pass.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) setExpanded(false)
  }

  useDialog(dialogRef, open, onClose)

  // Once per open: lock the page behind the dialog.
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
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
        padding: narrow ? 0 : expanded ? 16 : '8vh 16px 16px',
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
          ...(narrow ? {
            width: '100%', height: '100dvh', borderRadius: 0, border: 'none', overscrollBehavior: 'contain',
            padding: 'calc(12px + env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))'
              + ' calc(24px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))',
          } : null),
          ...(full
            ? { width: '100%', maxWidth: 'none', height: narrow ? '100dvh' : '100%', maxHeight: 'none' }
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
            {!narrow && <button
              type="button"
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
            </button>}
            <button type="button" onClick={onClose} aria-label="Lukk" title="Lukk" style={{
              border: 'none', background: 'transparent', cursor: 'pointer',
              color: C.textFaint, fontSize: narrow ? 26 : 20, lineHeight: 1, padding: 0, fontFamily: 'inherit',
              ...(narrow ? { width: 44, height: 44, marginRight: -10, marginTop: -8 } : null),
            }}>×</button>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}
