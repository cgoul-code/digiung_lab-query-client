import { useCallback, useEffect, useRef, useState } from 'react'
import { readJson } from '../api/client.js'
import { fetchAuthMe, fetchHistory, fetchMe, saveHistory } from '../api/history.js'
import { loadHistory, persistHistory } from '../lib/history.js'

// The samtalelogg: who is signed in, their log (from the server when it can
// see who they are, otherwise from this browser), and changes to it.
export function useHistoryLog(server) {
  // Conversation log (left panel). Identity comes from App Service Easy Auth via
  // /me; when present the log is mirrored server-side (/history) so it follows the
  // user across devices. Without identity it stays per-browser in localStorage.
  const [currentUser, setCurrentUser]   = useState(null)
  const userRef                         = useRef(null)
  // eslint-disable-next-line react-hooks/refs -- mirror for the log updaters, written during render as App always did
  userRef.current = currentUser
  const serverSyncRef                   = useRef(false)  // true only when the API sees our identity
  const [history, setHistory]           = useState(() => loadHistory(null))
  const [activeConvId, setActiveConvId] = useState(null)

  // Resolve identity, then load that user's log (server first, local cache fallback).
  // Two possible identity sources:
  //   1. API /me  — works when the App Service receives the principal (same origin
  //      or a Static Web Apps linked backend). Enables cross-device server sync.
  //   2. Static Web Apps /.auth/me — same origin as this SPA; gives the signed-in
  //      user even when the API can't see it, but only for per-browser namespacing.
  useEffect(() => {
    const base = server.replace(/\/$/, '')
    let cancelled = false
    ;(async () => {
      let user = null
      let serverBacked = false
      try {
        const r = await fetchMe(base)
        if (r.ok) { const u = (await readJson(r)).user; if (u) { user = u; serverBacked = true } }
      } catch { /* auth off or unreachable */ }
      if (!user) {
        try {
          const r = await fetchAuthMe()
          if (r.ok) { const cp = (await readJson(r)).clientPrincipal; if (cp?.userDetails) user = cp.userDetails }
        } catch { /* no SWA auth */ }
      }
      if (cancelled) return
      userRef.current = user
      serverSyncRef.current = serverBacked
      setCurrentUser(user)
      let list = loadHistory(user)
      if (serverBacked) {
        try {
          const r = await fetchHistory(base)
          if (r.ok) {
            const srv = (await readJson(r)).history
            if (Array.isArray(srv)) { list = srv; persistHistory(srv, user) }
          }
        } catch { /* keep local cache */ }
      }
      if (!cancelled) setHistory(list)
    })()
    return () => { cancelled = true }
  }, [server])

  // Mirror the full log to the server (fire-and-forget) — only when the API can
  // actually attribute it to this user; otherwise it stays per-browser.
  const syncServer = useCallback((list) => {
    if (!serverSyncRef.current) return
    const base = server.replace(/\/$/, '')
    saveHistory(base, list).catch(() => {})
  }, [server])

  const saveConversation = useCallback((entry) => {
    setHistory(prev => {
      const next = persistHistory([entry, ...prev.filter(c => c.id !== entry.id)], userRef.current)
      syncServer(next)
      return next
    })
    setActiveConvId(entry.id)
  }, [syncServer])
  const deleteConversation = useCallback((id) => {
    setHistory(prev => {
      const next = persistHistory(prev.filter(c => c.id !== id), userRef.current)
      syncServer(next)
      return next
    })
    setActiveConvId(cur => (cur === id ? null : cur))
  }, [syncServer])
  const clearHistory = useCallback(() => {
    if (!window.confirm('Slette hele samtaleloggen?')) return
    setHistory(() => { const next = persistHistory([], userRef.current); syncServer(next); return next })
    setActiveConvId(null)
  }, [syncServer])

  return {
    currentUser, history, activeConvId, setActiveConvId,
    saveConversation, deleteConversation, clearHistory,
  }
}
