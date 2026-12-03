import { useEffect, useMemo, useState } from 'react'
import { fetchEntryStats } from '../../api/adminDocs.js'
import { readJson } from '../../api/client.js'
import { LIST_FILTERS, NO_LIST_FILTER } from '../../content/fields.js'
import { entryKey } from '../../lib/keys.js'
import { listFilterMatch } from '../../lib/listFilter.js'

// The document list as the panel shows it: the column filters (cleared when
// the bank changes), what passes them, and their page count.
export function useEntryList(server, indexName, entries) {
  // Pages per document, read off the built index. The list itself knows how
  // many documents there are, not how much material that is.
  const [pageStats, setPageStats] = useState(null)
  useEffect(() => {
    if (!indexName || !entries) return
    let cancelled = false
    const base = server.replace(/\/$/, '')
    fetchEntryStats(base, indexName)
      .then(readJson)
      .then(d => { if (!cancelled) setPageStats(d.pages || {}) })
      .catch(() => { if (!cancelled) setPageStats({}) })   // an older server, or none
    return () => { cancelled = true }
  }, [server, indexName, entries])

  // Narrowing the list is a way of reading it, not a change to it: the build,
  // the pending count and the warnings all keep working on the whole list.
  const [listFilter, setListFilter] = useState(NO_LIST_FILTER)

  // A filter from the previous bank would hide everything in this one. Cleared
  // during render rather than in an effect, which would show the empty list first.
  const [filterBank, setFilterBank] = useState(indexName)
  if (filterBank !== indexName) {
    setFilterBank(indexName)
    setListFilter(NO_LIST_FILTER)
  }

  const filterValues = useMemo(() => {
    const out = {}
    for (const f of LIST_FILTERS) {
      if (f.kind !== 'value') continue
      const seen = new Set()
      let blanks = false
      for (const e of (entries || [])) {
        const v = e?.[f.key]
        if (v == null || String(v).trim() === '') blanks = true
        else seen.add(String(v).trim())
      }
      const values = [...seen].sort((a, b) => (
        f.key === 'publisert_arstall' ? Number(b) - Number(a) : a.localeCompare(b, 'no')
      ))
      out[f.key] = { values, blanks }
    }
    return out
  }, [entries])

  const filterActive = LIST_FILTERS.some(f => listFilter[f.key])
  const shownEntries = useMemo(() => (entries || []).filter(e => (
    LIST_FILTERS.every(f => listFilterMatch(e, f, listFilter[f.key]))
  )), [entries, listFilter])

  // Counted over what the list shows, so a filtered list sums its own rows.
  const shownPages = useMemo(() => {
    let sum = 0
    let unknown = 0
    for (const e of shownEntries) {
      const p = pageStats?.[entryKey(e)]
      if (p > 0) sum += p
      else unknown++
    }
    return { sum, unknown }
  }, [pageStats, shownEntries])

  return { listFilter, setListFilter, filterValues, filterActive, shownEntries, shownPages }
}
