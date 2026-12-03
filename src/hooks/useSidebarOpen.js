import { useEffect, useState } from 'react'
import { SIDEBAR_STORAGE_KEY } from '../lib/storage.js'

// Whether the samtalelogg rail is open, remembered in this browser.
export function useSidebarOpen() {
  const [sidebarOpen, setSidebarOpen]   = useState(() => {
    try { return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== '0' } catch { return true }
  })
  useEffect(() => {
    try { window.localStorage.setItem(SIDEBAR_STORAGE_KEY, sidebarOpen ? '1' : '0') } catch { /* ignore */ }
  }, [sidebarOpen])

  return [sidebarOpen, setSidebarOpen]
}
