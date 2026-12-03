import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchBankLabels, fetchExampleQuestions, fetchIndexes, fetchIndexQueryTypes, fetchQueryTypes,
} from '../api/catalog.js'
import { readJson } from '../api/client.js'
import { queryTypesForIndex, registerExampleQuestions, registerQueryTypes } from '../lib/registry.js'
import { INDEX_STORAGE_KEY } from '../lib/storage.js'

// What the server offers: the banks and their labels, the analysemaler and
// which ones each bank offers, and the example questions — plus the selected
// bank, restored from the last visit.
//
// `online` is false while the server cannot be reached at all. Nothing is
// fetched then, and nothing from an earlier server is shown; when it is
// reachable again the catalogue is loaded afresh.
export function useCatalog(server, online = true) {
  const [indexes, setIndexes]           = useState([])
  const indexesRef                      = useRef(indexes)
  // eslint-disable-next-line react-hooks/refs -- mirror for callbacks, written during render as App always did
  indexesRef.current = indexes
  const [bankLabels, setBankLabels]     = useState({})
  // { indexName: [keys] }, or null while /admin/index-query-types is out. The
  // two are not interchangeable: {} says "no bank pins anything", which offers
  // every mal, so an unanswered call must not be able to look like one.
  const [indexQueryTypes, setIndexQueryTypes] = useState(null)
  const [selectedIndex, setSelectedIndex] = useState('')
  const selectedIndexRef                = useRef('')
  // null until /query-types has answered - same reasoning as indexQueryTypes.
  const [queryTypeDefs, setQueryTypeDefs] = useState(null)
  // Two sources, two errors: one answering fine must not wipe the other's.
  const [catalogErr, setCatalogErr] = useState('')       // /query-types
  const [bankPinsErr, setBankPinsErr] = useState('')     // /admin/index-query-types
  const queryTypesErr = catalogErr || bankPinsErr
  // /indexes failed: without it there is no bank selector at all (audit M14).
  const [indexesErr, setIndexesErr] = useState('')
  // Bumped when the stored questions change, so the empty state re-renders.
  const [, setExamplesVersion] = useState(0)

  // A new server starts from nothing: the old one's banks and templates must
  // not stay on screen as if the new one had them. Reset during render, as
  // the server prop changes, rather than in an effect a render too late.
  const [catalogServer, setCatalogServer] = useState(server)
  if (catalogServer !== server) {
    setCatalogServer(server)
    setIndexes([]); setBankLabels({}); setIndexQueryTypes(null); setQueryTypeDefs(null)
    setCatalogErr(''); setBankPinsErr(''); setIndexesErr('')
    setSelectedIndex('')
  }

  // Only the analysetyper the selected dokumentbank offers - null while we
  // still lack the pieces to say. Both calls must be in: queryTypesForIndex
  // filters the QUERY_TYPES catalogue by the bank's pinned keys, so running it
  // on a half-loaded catalogue drops every mal the bank pinned that
  // /query-types hasn't delivered yet, leaving 'Fri dybdeanalyse' standing alone.
  const availableQueryTypes = useMemo(
    () => (indexQueryTypes && queryTypeDefs
      ? queryTypesForIndex(selectedIndex, indexQueryTypes)
      : null),
    // queryTypeDefs isn't read here, but registerQueryTypes refills the module
    // array QUERY_TYPES when it lands, and that has to recompute this.
    [selectedIndex, indexQueryTypes, queryTypeDefs]
  )

  // Each refresh takes an optional AbortSignal: the load below cancels its
  // calls when the server changes, and an answer for the old server must not
  // land - not even one that was already being read when the switch came.
  const refreshExamples = useCallback((signal) => {
    const base = server.replace(/\/$/, '')
    return fetchExampleQuestions(base, signal)
      .then(readJson)
      .then(map => {
        if (signal?.aborted) return
        registerExampleQuestions(map); setExamplesVersion(v => v + 1)
      })
      .catch(() => {})
  }, [server])

  const refreshQueryTypes = useCallback((signal) => {
    const base = server.replace(/\/$/, '')
    return fetchQueryTypes(base, signal)
      .then(readJson)
      .then(defs => {
        if (signal?.aborted) return
        registerQueryTypes(defs); setQueryTypeDefs(defs); setCatalogErr('')
      })
      // Say so rather than carrying on: swallowing this used to leave
      // QUERY_TYPES holding only the innebygde maler for the whole session.
      .catch(() => { if (!signal?.aborted) setCatalogErr('Kunne ikke laste analysemalene fra serveren.') })
  }, [server])

  // Per-index analysetype overrides ({ indexName: [keys] }); needed before we
  // can decide which types a (newly created) index actually exposes.
  const refreshIndexQueryTypes = useCallback((signal) => {
    const base = server.replace(/\/$/, '')
    return fetchIndexQueryTypes(base, signal)
      .then(readJson)
      .then(map => {
        if (signal?.aborted) return null
        const m = map && typeof map === 'object' ? map : {}
        setIndexQueryTypes(m); setBankPinsErr('')
        return m
      })
      // Deliberately not {} - that reads as "no bank pins anything" and would
      // offer every mal as though nothing had ever been saved.
      .catch(() => {
        if (!signal?.aborted) setBankPinsErr('Kunne ikke laste hvilke analysemaler banken tilbyr.')
        return null
      })
  }, [server])

  useEffect(() => {
    if (!online) return
    const base = server.replace(/\/$/, '')
    const controller = new AbortController()
    const { signal } = controller
    selectedIndexRef.current = ''
    // The analysetype is no longer restored here: it needs the malkatalog as
    // well, and these calls land in whatever order the network gives them.
    // The effect above does it once both are in.
    fetchIndexes(base, signal)
      .then(readJson)
      .then(list => {
        if (signal.aborted) return
        setIndexesErr('')
        setIndexes(list)
        if (list.length && !selectedIndexRef.current) {
          // Restore the last-used index when it still exists, else default to first.
          let saved = ''
          try { saved = window.localStorage.getItem(INDEX_STORAGE_KEY) || '' } catch { /* ignore */ }
          const initial = list.includes(saved) ? saved : list[0]
          selectedIndexRef.current = initial
          setSelectedIndex(initial)
        }
      })
      .catch(e => {
        if (!signal.aborted) setIndexesErr(`Kunne ikke laste dokumentbankene fra serveren. ${e.message}`)
      })
    refreshIndexQueryTypes(signal)
    refreshQueryTypes(signal)
    refreshExamples(signal)
    // Without labels every bank shows its key, so a failure here is cosmetic.
    fetchBankLabels(base, signal)
      .then(readJson)
      .then(map => { if (!signal.aborted) setBankLabels(map && typeof map === 'object' ? map : {}) })
      .catch(() => {})
    // A server switch (or going offline) cancels whatever is still out.
    return () => controller.abort()
  }, [server, online, refreshQueryTypes, refreshIndexQueryTypes, refreshExamples])

  // Remember the selected index across sessions (mirrors theme persistence).
  useEffect(() => {
    if (selectedIndex) {
      try { window.localStorage.setItem(INDEX_STORAGE_KEY, selectedIndex) } catch { /* ignore */ }
    }
  }, [selectedIndex])

  return {
    indexes: online ? indexes : [], setIndexes, indexesRef, bankLabels, setBankLabels,
    selectedIndex, setSelectedIndex, selectedIndexRef,
    queryTypeDefs, queryTypesErr, indexesErr, availableQueryTypes,
    refreshExamples, refreshQueryTypes, refreshIndexQueryTypes,
  }
}
