import { useEffect, useRef, useState } from 'react'
import { QUERYTYPE_STORAGE_KEY } from '../lib/storage.js'

// The selected analysemal: restored from the last visit once the bank's list
// is known, kept inside that list, and remembered.
export function useQueryType(availableQueryTypes) {
  const [queryType, setQueryType]       = useState('free')
  // Frozen snapshot of the last-used report type, read once at mount. We can't
  // init queryType from it directly: until the bank and the malkatalog are both
  // known, that report type may not be "available" yet and the reset effect
  // below would wipe it. It is restored once availableQueryTypes exists.
  const [savedQueryType] = useState(() => {
    try { return window.localStorage.getItem(QUERYTYPE_STORAGE_KEY) || '' } catch { return '' }
  })

  // Restore the last-used analysetype the first time we know what the bank
  // offers, then keep the selection inside that list.
  const queryTypeRestored = useRef(false)
  useEffect(() => {
    if (!availableQueryTypes) return
    const offers = (key) => availableQueryTypes.some(qt => qt.key === key)
    if (!queryTypeRestored.current) {
      queryTypeRestored.current = true
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restores the template once the list is known, as before
      if (savedQueryType && offers(savedQueryType)) { setQueryType(savedQueryType); return }
    }
    if (!offers(queryType)) setQueryType(availableQueryTypes[0]?.key || 'free')
  }, [availableQueryTypes, queryType, savedQueryType])

  // Persist report type so the app resumes where the user left off - but not
  // before the list is known, or the fallback above writes 'free' over the
  // stored choice while the bank's maler are still on their way.
  useEffect(() => {
    if (!availableQueryTypes) return
    try { window.localStorage.setItem(QUERYTYPE_STORAGE_KEY, queryType) } catch { /* ignore */ }
  }, [availableQueryTypes, queryType])

  return [queryType, setQueryType]
}
