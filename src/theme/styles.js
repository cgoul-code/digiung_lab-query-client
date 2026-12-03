import { C, metaLabel } from './theme.js'

// Shared styles that depend on the palette are getters: each read builds a
// fresh object from the current C. React freezes style objects in dev, so a
// module-level object can't be re-coloured in place, and one built once at
// load kept the light palette in "Mørk" (audit H5).
export const ui = {
  get smallBtn() {
    return {
      border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
      borderRadius: 6, height: 24, padding: '0 8px', fontSize: 12, fontWeight: 500,
      cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
    }
  },
  get wzLabel() { return { ...metaLabel, marginBottom: 4 } },
  get wzHint() { return { fontSize: 11, color: C.textFaint, marginTop: 3, lineHeight: 1.55 } },
}

// Applied to whatever must not be touched while a job runs. Inert rather than
// hidden: you can still read what's there, it just can't be clicked. The style
// only blocks the mouse, so every container using it also gets the `inert`
// attribute (keyboard and assistive tech), and key controls `disabled`.
export function lockedWhile(locked) {
  return locked ? { pointerEvents: 'none', opacity: 0.4, userSelect: 'none' } : null
}

// Set by App on every render from the breakpoint (hooks/useMediaQuery.js),
// the way applyTheme sets the palette: on a phone the shared buttons below
// are 44 px tall, without every caller having to ask.
let touchLayout = false
export function setTouchLayout(on) { touchLayout = !!on }
const touchHeight = () => (touchLayout ? { minHeight: 44 } : null)

// shared button + input styles for the admin view
// Getters for the same reason as `ui` above: fresh, current-palette objects.
export const btn = {
  get primary() {
    return {
      padding: '8px 16px', borderRadius: 8, border: 'none',
      background: C.accent, color: C.onAccent, cursor: 'pointer',
      fontSize: 13, fontWeight: 600, fontFamily: 'inherit', ...touchHeight(),
    }
  },
  get ghost() {
    return {
      padding: '8px 14px', borderRadius: 8,
      border: `1px solid ${C.border}`, background: C.surface, color: C.textMute,
      cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: 500, ...touchHeight(),
    }
  },
  get danger() {
    return {
      padding: '8px 14px', borderRadius: 8,
      border: `1px solid ${C.border}`, background: C.surface, color: C.danger,
      cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', fontWeight: 500, ...touchHeight(),
    }
  },
}
export const inp = {
  get text() {
    return {
      ...touchHeight(),
      width: '100%', padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: 8,
      fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box', background: C.surface, color: C.text,
    }
  },
  get textarea() {
    return { ...inp.text, resize: 'vertical', minHeight: 60 }
  },
}

// The smallest comfortable touch target (WCAG 2.5.5, Apple HIG): applied to
// primary actions on narrow screens.
export const TAP = 44
export function tapTarget(narrow) {
  return narrow ? { minHeight: TAP, minWidth: TAP } : null
}
