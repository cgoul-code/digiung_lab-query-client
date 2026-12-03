import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchFilterOptions } from '../api/catalog.js'
import { readJson } from '../api/client.js'

// The Filtre drawer: the values on offer for the selected bank, the draft
// being picked, and the filters applied to the next run.
export function useFilters(server, selectedIndex) {
  const [filtersOpen, setFiltersOpen]   = useState(false)
  const [options, setOptions]           = useState({})
  const [entries, setEntries]           = useState([])
  const [optionsErr, setOptionsErr]     = useState('')

  const [draft, setDraft]                   = useState({})
  const draftRef                            = useRef({})
  const [activeFilters, setActiveFilters]   = useState({})
  const activeFiltersRef                    = useRef({})

  // Reload the filter options from document_store.json. Called on index/server
  // change and again whenever the bank is rebuilt, so a just-added document shows
  // up without having to switch index or reload the page. Keeps the user's active
  // filter selection intact — only the available options are refreshed.
  const refreshFilters = useCallback((signal) => {
    const base = server.replace(/\/$/, '')
    return fetchFilterOptions(base, selectedIndex, signal)
      .then(readJson)
      .then(({ _entries = [], ...fields }) => { setEntries(_entries); setOptions(fields); setOptionsErr('') })
      .catch(err => { if (err.name !== 'AbortError') setOptionsErr('Kunne ikke laste filtervalg fra serveren') })
  }, [server, selectedIndex])

  useEffect(() => {
    // Switching index or server starts from a clean slate; a refresh does not.
    draftRef.current = {}
    activeFiltersRef.current = {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a bank or server change resets the filters, as before
    setDraft({})
    setActiveFilters({})
    setOptions({})

    const controller = new AbortController()
    refreshFilters(controller.signal)
    return () => controller.abort()
  }, [refreshFilters])

  const handleDraftChange = (field, vals) => {
    const next = { ...draftRef.current, [field]: vals }
    draftRef.current = next
    setDraft(next)
  }

  const applyFilters = useCallback(() => {
    const applied = {}
    Object.entries(draftRef.current).forEach(([key, vals]) => {
      if (vals?.length) applied[key] = vals
    })
    activeFiltersRef.current = applied
    setActiveFilters(applied)
    setFiltersOpen(false)
  }, [])

  const clearFilters = () => {
    draftRef.current = {}
    activeFiltersRef.current = {}
    setDraft({})
    setActiveFilters({})
  }

  const removeValue = (field, val) => {
    const next = (activeFiltersRef.current[field] || []).filter(v => v !== val)
    const updated = { ...activeFiltersRef.current }
    if (next.length) updated[field] = next
    else delete updated[field]
    activeFiltersRef.current = updated
    draftRef.current = { ...draftRef.current, [field]: next }
    setActiveFilters({ ...updated })
    setDraft({ ...draftRef.current })
  }

  const activeCount = Object.values(activeFilters).flat().length

  const cascadingOptions = useMemo(() => {
    if (!entries.length) return options
    const result = {}
    Object.keys(options).forEach(field => {
      const filtered = entries.filter(entry =>
        Object.entries(draft).every(([key, vals]) => {
          if (key === field || !vals?.length) return true
          const raw = String(entry[key] ?? '').trim()
          return vals.some(v => raw.split(';').map(s => s.trim()).includes(v))
        })
      )
      const vals = new Set()
      filtered.forEach(entry => {
        String(entry[field] ?? '').trim().split(';').forEach(p => { p = p.trim(); if (p) vals.add(p) })
      })
      result[field] = [...vals].sort()
    })
    return result
  }, [entries, options, draft])

  return {
    filtersOpen, setFiltersOpen, draft, activeFilters, activeFiltersRef, entries, optionsErr,
    refreshFilters, handleDraftChange, applyFilters, clearFilters, removeValue,
    activeCount, cascadingOptions,
  }
}
