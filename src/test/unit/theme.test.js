import { btn, inp, lockedWhile, ui } from '../../theme/styles.js'
import { applyTheme, C, card, metaLabel } from '../../theme/theme.js'
import { DEFAULT_THEME, THEMES } from '../../theme/themes.js'
import { describe, it, expect, afterEach } from 'vitest'

describe('theme module', () => {
  afterEach(() => applyTheme(DEFAULT_THEME))

  it('recolours the shared objects in place', () => {
    const sameC = C
    applyTheme('dark')
    expect(C).toBe(sameC)
    expect(C.bg).toBe(THEMES.dark.bg)
    expect(card.background).toBe(THEMES.dark.surface)
    expect(metaLabel.color).toBe(THEMES.dark.textMute)
    expect(document.body.style.color).not.toBe('')
  })

  it('builds shared styles from the current palette on every read', () => {
    applyTheme('dark')
    expect(btn.primary.background).toBe(THEMES.dark.accent)
    expect(ui.smallBtn.background).toBe(THEMES.dark.bg)
    expect(inp.textarea.background).toBe(THEMES.dark.surface)
    applyTheme('sea')
    expect(btn.primary.background).toBe(THEMES.sea.accent)
    expect(btn.primary).not.toBe(btn.primary)
  })

  it('falls back to the default theme for an unknown name', () => {
    applyTheme('nope')
    expect(C.accent).toBe(THEMES[DEFAULT_THEME].accent)
  })

  it('locks only while locked', () => {
    expect(lockedWhile(false)).toBeNull()
    expect(lockedWhile(true)).toMatchObject({ pointerEvents: 'none' })
  })
})
