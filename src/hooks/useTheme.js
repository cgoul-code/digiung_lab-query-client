import { useEffect, useState } from 'react'
import { THEME_STORAGE_KEY } from '../lib/storage.js'
import { applyTheme } from '../theme/theme.js'
import { DEFAULT_THEME, THEMES } from '../theme/themes.js'

// The chosen theme, remembered in this browser, and applied to the shared
// palette objects (theme/theme.js) on every render.
export function useTheme() {
  const [themeName, setThemeName]       = useState(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (saved && THEMES[saved]) return saved
    } catch { /* ignore */ }
    return DEFAULT_THEME
  })

  // Apply synchronously during render so children see the fresh palette on
  // the same render that themeName changes. useEffect would run too late.
  applyTheme(themeName)

  useEffect(() => {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, themeName) } catch { /* ignore */ }
  }, [themeName])

  return [themeName, setThemeName]
}
