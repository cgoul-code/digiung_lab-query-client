import { useEffect, useRef } from 'react'
import { useDialog } from '../hooks/useDialog.js'
import { useNarrow } from '../hooks/useMediaQuery.js'
import { card } from '../theme/theme.js'

// Opened from Innstillinger, and modal: while a dokumentbank or its templates
// are being edited, the analysis behind is deliberately out of reach, so the two
// can't be operated against each other mid-edit.
//
// Escape closes it through `onClose`, so the documents panel's guard against
// discarding unbuilt changes still asks first. A dialog opened inside the panel
// is on top and takes the Escape instead (useDialog), so one keypress never
// closes both.
export function AdminDrawer({ open, onClose, label, children }) {
  const panelRef = useRef(null)
  // On a phone the panel takes the whole screen, inside the safe area.
  const narrow = useNarrow()
  useDialog(panelRef, open, onClose)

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
      // a text selection out of the panel shouldn't dismiss it.
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 400,
        background: 'rgba(15,23,42,0.45)', backdropFilter: 'blur(2px)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        padding: narrow ? 0 : '4vh 16px 16px',
      }}>
      <aside ref={panelRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} style={{
        ...card, width: 'min(1100px, 100%)', maxHeight: '92vh', overflowY: 'auto', outline: 'none',
        padding: '1.25rem 1.5rem 2rem', boxShadow: '0 24px 60px rgba(15,23,42,0.28)',
        ...(narrow ? {
          width: '100%', height: '100dvh', maxHeight: 'none', borderRadius: 0, border: 'none',
          overscrollBehavior: 'contain',
          padding: 'calc(12px + env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))'
            + ' calc(32px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left))',
        } : null),
      }}>
        {children}
      </aside>
    </div>
  )
}
