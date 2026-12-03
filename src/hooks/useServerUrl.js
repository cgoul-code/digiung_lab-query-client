import { useEffect, useState } from 'react'
import { webserverEndPoint } from '../api/config.js'
import { SERVER_STORAGE_KEY } from '../lib/storage.js'
import { isHttpUrl } from '../lib/url.js'

// The server URL in use: the build's default, or one set under Innstillinger
// and remembered in this browser.
export function useServerUrl() {
  const [server, setServer]             = useState(() => {
    try {
      const saved = window.localStorage.getItem(SERVER_STORAGE_KEY)
      if (saved && isHttpUrl(saved)) return saved
    } catch { /* private window */ }
    return webserverEndPoint
  })
  // Remembered only while it differs from the build's default, so a later
  // deploy with a new default is not overridden by a stale copy.
  useEffect(() => {
    try {
      if (server === webserverEndPoint) window.localStorage.removeItem(SERVER_STORAGE_KEY)
      else window.localStorage.setItem(SERVER_STORAGE_KEY, server)
    } catch { /* private window */ }
  }, [server])

  return [server, setServer]
}
