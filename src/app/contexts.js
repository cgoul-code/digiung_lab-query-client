import { createContext, useCallback, useContext } from 'react'
import { safeHref } from '../lib/url.js'

// The server the results came from, so a document link it sent as a path can be
// opened against it.
export const ServerContext = createContext('')

// Display names for the banks, {index_name: label}. The key is what every call
// to the server uses; the label is only what a person reads.
export const BankLabelsContext = createContext({})

export function useBankName() {
  const labels = useContext(BankLabelsContext)
  return (name) => (name && labels[name]) || name
}

// Where to open a document an analysis cites: its original source when it has
// one, otherwise the copy the analysis read — a path on the server.
export function useDocHref() {
  const server = useContext(ServerContext).replace(/\/$/, '')
  // Stable, so it can sit in a dependency list without re-running the memo on
  // every render.
  return useCallback((obj) => {
    if (!obj || typeof obj !== 'object') return ''
    const url = (obj.kilde_url || '').trim()
    if (url) return safeHref(url)
    const link = (obj.doc_link || '').trim()
    return safeHref(link.startsWith('/') ? server + link : link)
  }, [server])
}
