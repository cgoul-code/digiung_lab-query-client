import { useEffect, useRef } from 'react'

// Behaviour shared by every modal dialog: focus moves in when it opens, Tab
// and Shift+Tab stay inside, Escape closes it, and focus goes back to the
// control that opened it.
//
// Dialogs can sit on top of each other (the entry editor inside the documents
// panel). Only the topmost one answers Escape and traps Tab, so one keypress
// never closes two. Closing goes through `onClose`, so a caller's guard (the
// documents panel asking before it discards changes) still has its say.
//
// Something that handles Escape itself first — a popover inside the dialog —
// calls preventDefault() on the event, and the dialog leaves it alone.

const openDialogs = []

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',')

function focusables(node) {
  return [...node.querySelectorAll(FOCUSABLE)].filter(el => !el.closest('[inert]'))
}

function trapTab(e, node) {
  const items = focusables(node)
  if (!items.length) {
    e.preventDefault()
    node.focus()
    return
  }
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement
  if (!node.contains(active)) {
    e.preventDefault()
    ;(e.shiftKey ? last : first).focus()
  } else if (e.shiftKey && (active === first || active === node)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && active === last) {
    e.preventDefault()
    first.focus()
  }
}

export function useDialog(ref, open, onClose) {
  // The caller usually writes onClose inline; read the latest one when a key
  // arrives instead of re-running the effect (and re-focusing) every render.
  const onCloseRef = useRef(onClose)
  useEffect(() => { onCloseRef.current = onClose })

  useEffect(() => {
    if (!open) return
    const node = ref.current
    if (!node) return
    const opener = document.activeElement
    const self = { node }
    openDialogs.push(self)
    node.focus({ preventScroll: true })

    const onKey = (e) => {
      if (openDialogs[openDialogs.length - 1] !== self) return
      // Escape while an IME is composing (Japanese, Chinese, some phone
      // keyboards) cancels the composition - it must not close the dialog too.
      if (e.isComposing || e.keyCode === 229) return
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        onCloseRef.current?.()
      } else if (e.key === 'Tab') {
        trapTab(e, node)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      openDialogs.splice(openDialogs.indexOf(self), 1)
      // Back to where the user was, if that control is still on the page.
      if (opener && opener !== document.body && opener.isConnected && typeof opener.focus === 'function') {
        opener.focus({ preventScroll: true })
      }
    }
  }, [open, ref])
}
