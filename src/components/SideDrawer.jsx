import { useEffect, useRef } from 'react'
import { useDialog } from '../hooks/useDialog.js'
import { C } from '../theme/theme.js'

// A panel that slides over the page from the left edge on small screens: the
// samtalelogg on phones and tablets. A modal dialog like the others
// (useDialog): focus moves in and stays, Escape and the backdrop close it, and
// focus goes back to the button that opened it.
export function SideDrawer({ open, onClose, label, children }) {
  const panelRef = useRef(null)
  useDialog(panelRef, open, onClose)

  // overflow: hidden alone doesn't stop iOS Safari scrolling the page behind
  // the drawer. Pinning the body in place does; the page's scroll position is
  // put back when the drawer closes.
  useEffect(() => {
    if (!open) return
    const body = document.body.style
    const prev = { overflow: body.overflow, position: body.position, top: body.top, width: body.width }
    const scrollY = window.scrollY
    Object.assign(body, { overflow: 'hidden', position: 'fixed', top: `-${scrollY}px`, width: '100%' })
    return () => {
      Object.assign(body, prev)
      window.scrollTo(0, scrollY)
    }
  }, [open])

  if (!open) return null

  return (
    <div
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        background: 'rgba(15,23,42,0.45)', overscrollBehavior: 'contain',
      }}>
      <aside ref={panelRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} style={{
        position: 'absolute', top: 0, left: 0, bottom: 0,
        width: 'min(340px, 88vw)', height: '100dvh',
        background: C.surface, borderRight: `1px solid ${C.border}`,
        boxShadow: '0 18px 48px rgba(15,23,42,0.24)',
        display: 'flex', flexDirection: 'column', outline: 'none', overscrollBehavior: 'contain',
        paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
      }}>
        {children}
      </aside>
    </div>
  )
}
