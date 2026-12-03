import { DEFAULT_THEME, THEMES } from './themes.js'

// Mutable palette objects — components reference these by name and read fresh
// values on every render, so mutating in place updates the whole UI on theme switch.
export const C = { ...THEMES[DEFAULT_THEME] }
export const card = {
  background: C.surface,
  borderRadius: 12,
  border: `1px solid ${C.border}`,
  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
}
// A section label is a word, not shouting. Hierarchy comes from size and
// colour, so there is no uppercase and no tracking.
export const metaLabel = {
  fontSize: 12, fontWeight: 500, color: C.textMute, letterSpacing: 0,
}
// Figures line up in a column and never jump as they tick.
export const MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
export const figure = { fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }

export function applyTheme(name) {
  const t = THEMES[name] || THEMES[DEFAULT_THEME]
  Object.assign(C, t)
  Object.assign(card, {
    background: C.surface,
    border: `1px solid ${C.border}`,
  })
  Object.assign(metaLabel, { color: C.textMute })
  if (typeof document !== 'undefined') {
    document.body.style.background = C.bg
    document.body.style.color = C.text
    // For the global :focus-visible ring in index.css.
    document.documentElement.style.setProperty('--accent', C.accent)
  }
}
