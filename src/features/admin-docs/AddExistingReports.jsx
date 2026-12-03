import { useEffect, useMemo, useState } from 'react'
import { addEntry, fetchReports } from '../../api/adminDocs.js'
import { readJson } from '../../api/client.js'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { btn } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'
import { ReportPicker } from './ReportPicker.jsx'

// Pull reports that already exist in other banks into this one. The catalogue
// entry carries the whole document_store record, so posting it as JSON reuses
// the file on disk — nothing is uploaded twice, and the same document can serve
// several banks.
export function AddExistingReports({ server, indexName, entries, onAdded, onClose }) {
  const [reports, setReports]   = useState(null)
  const [selected, setSelected] = useState(() => new Set())
  const [search, setSearch]     = useState('')
  const [busy, setBusy]         = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [result, setResult]     = useState(null)

  useEffect(() => {
    let cancelled = false
    const base = server.replace(/\/$/, '')
    fetchReports(base)
      .then(readJson)
      .then(d => { if (!cancelled) setReports(d.reports || []) })
      .catch(() => { if (!cancelled) setReports([]) })
    return () => { cancelled = true }
  }, [server])

  // The catalogue keys on url-or-basename; match the bank's own entries the
  // same way so what's already here is filtered out rather than offered again.
  const already = useMemo(() => {
    const set = new Set()
    for (const e of entries || []) {
      const k = e.url || (e.filnavn || '').replace(/\\/g, '/').split('/').pop()
      if (k) set.add(k.toLowerCase())
    }
    return set
  }, [entries])

  const available = useMemo(
    () => (reports || []).filter(r => !already.has((r.key || '').toLowerCase())),
    [reports, already])

  const chosen = available.filter(r => selected.has(r.key))
  const urlCount = chosen.filter(r => r.kind === 'url').length

  const add = async () => {
    setBusy(true)
    setProgress({ done: 0, total: chosen.length })
    const base = server.replace(/\/$/, '')
    const added = []
    const failed = []
    let skipped = 0
    for (let i = 0; i < chosen.length; i++) {
      setProgress({ done: i, total: chosen.length })
      const r = chosen[i]
      try {
        const res = await addEntry(base, indexName, r.entry)
        if (res.status === 409) { skipped++; continue }
        const data = await readJson(res)
        if (data.entry) added.push(data.entry)
      } catch (e) {
        failed.push({ name: r.tittel || r.key, error: e.message })
      }
    }
    setProgress(p => ({ ...p, done: p.total }))
    setBusy(false)
    setResult({ added: added.length, skipped, failed })
    if (added.length) onAdded(added)
  }

  if (busy) {
    const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
    return (
      <div>
        <div style={{ fontSize: 13, color: C.text, fontWeight: 600, marginBottom: 8 }}>
          Legger til {Math.min(progress.done + 1, progress.total)} av {progress.total}
        </div>
        <div style={{ height: 6, borderRadius: 99, background: C.bg, overflow: 'hidden' }}>
          <div style={{
            height: '100%', background: C.accent,
            transform: `scaleX(${pct / 100})`, transformOrigin: 'left',
            transition: 'transform .2s ease-out',
          }} />
        </div>
      </div>
    )
  }

  if (result) {
    return (
      <div>
        <div style={{ fontSize: 13, color: C.text, fontWeight: 600, marginBottom: 6 }}>Ferdig</div>
        <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6 }}>
          {result.added} lagt til
          {result.skipped > 0 && ` · ${result.skipped} fantes fra før`}
          {result.failed.length > 0 && ` · ${result.failed.length} feilet`}
        </div>
        {result.failed.length > 0 && (
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12, color: C.danger, lineHeight: 1.6, maxHeight: 140, overflowY: 'auto' }}>
            {result.failed.map((f, i) => <li key={i}>{f.name}: {f.error}</li>)}
          </ul>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          <button onClick={onClose} style={btn.primary}>Lukk</button>
        </div>
      </div>
    )
  }

  if (reports === null) {
    return <div style={{ fontSize: 13, color: C.textMute, display: 'inline-flex', alignItems: 'center' }}>Henter rapporter<LoadingDots /></div>
  }

  return (
    <div>
      <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 12 }}>
        Dokumenter som allerede finnes i andre dokumentbanker. De deler samme fil
        på serveren, så ingenting lastes opp på nytt.
        {available.length === 0 && ' Alle tilgjengelige rapporter ligger allerede i denne banken.'}
      </div>

      <ReportPicker
        reports={available}
        selected={selected}
        search={search}
        onSearch={setSearch}
        onToggle={(key) => setSelected(prev => {
          const next = new Set(prev)
          if (next.has(key)) next.delete(key); else next.add(key)
          return next
        })}
        onSelectAll={(keys) => setSelected(new Set(keys))}
        onClear={() => setSelected(new Set())}
      />

      {urlCount > 0 && (
        <div style={{
          marginTop: 10, padding: '9px 12px', borderRadius: 8,
          background: C.warnBg, border: `1px solid ${C.border}`,
          fontSize: 12.5, color: C.textMute, lineHeight: 1.6,
        }}>
          {urlCount} av valget er nettsider. De legges inn som lenker og hentes på
          nytt ved hver bygging — i motsetning til nye dokumentbanker, der slike
          kilder lastes ned til en fil med én gang.
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
        <button onClick={add} disabled={!chosen.length}
          style={{ ...btn.primary, ...(chosen.length ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          {chosen.length ? `Legg til ${chosen.length} ${chosen.length === 1 ? 'rapport' : 'rapporter'}` : 'Ingen valgt'}
        </button>
        <button onClick={onClose} style={btn.ghost}>Avbryt</button>
      </div>
    </div>
  )
}
