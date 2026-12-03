import { useEffect, useState } from 'react'
import { SIDEBAR_STORAGE_KEY } from '../lib/storage.js'

// Whether the samtalelogg is open. Beside the page (wide screens) it is a rail
// the user opens or folds away, remembered in this browser. On phones and
// tablets (`compact`) it is an overlay drawer instead: always closed when the
// page loads, and opening it there doesn't change the desktop choice.
export function useSidebarOpen(compact) {
  const [railOpen, setRailOpen] = useState(() => {
    try { return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== '0' } catch { return true }
  })
  const [drawerOpen, setDrawerOpen] = useState(false)
  useEffect(() => {
    try { window.localStorage.setItem(SIDEBAR_STORAGE_KEY, railOpen ? '1' : '0') } catch { /* ignore */ }
  }, [railOpen])

  return compact ? [drawerOpen, setDrawerOpen] : [railOpen, setRailOpen]
}
