import { useEffect, useMemo, useRef, useState } from 'react'
import { deriveFileMetadata, uploadEntry } from '../../api/adminDocs.js'
import { readJson } from '../../api/client.js'
import { ADMIN_FIELDS } from '../../content/fields.js'
import { titleFromFilename } from '../../lib/files.js'
import { formatBytes } from '../../lib/format.js'
import { entrySource } from '../../lib/keys.js'
import { btn } from '../../theme/styles.js'
import { C, metaLabel } from '../../theme/theme.js'

// Bulk-add every document in a folder the user picks. Files already in the list
// are filtered out *before* anything is sent: the server writes an uploaded file
// to disk before it reports the duplicate, so posting a known filename would
// overwrite the stored copy even though the entry itself is kept.
// Adds many documents in one pass. It receives files already chosen in the add
// form and only decides what to do with them: anything already in the list is
// filtered out *before* upload, because the server writes an uploaded file to
// disk before it reports the duplicate — posting a known filename would
// overwrite the stored copy even though the entry itself is kept.
export function BulkAddPanel({ server, indexName, entries, files, scanned, unsupported, onImported, onClose, onBusyChange }) {
  const [excluded, setExcluded] = useState(() => new Set())
  const [derive, setDerive]     = useState(true)
  const [running, setRunning]   = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0, current: '' })
  const [result, setResult]     = useState(null)
  const cancelRef = useRef(false)

  useEffect(() => { onBusyChange?.(running) }, [running, onBusyChange])

  const existing = useMemo(() => {
    const set = new Set()
    for (const e of entries || []) {
      const src = entrySource(e)
      if (src && src !== '—') set.add(src.toLowerCase())
    }
    return set
  }, [entries])

  const fresh   = useMemo(() => files.filter(f => !existing.has(f.name.toLowerCase())), [files, existing])
  const skipped = useMemo(() => files.filter(f => existing.has(f.name.toLowerCase())).map(f => f.name), [files, existing])
  const selectedFiles = fresh.filter(f => !excluded.has(f.name))

  const toggleFile = (name) => setExcluded(prev => {
    const next = new Set(prev)
    if (next.has(name)) next.delete(name); else next.add(name)
    return next
  })

  // Derive first, then create the entry with the metadata attached — the same
  // order the single-document form uses, and one round trip less than creating
  // the entry and patching it afterwards.
  const deriveFields = async (base, file) => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await deriveFileMetadata(base, fd)
    const data = await readJson(res)
    return data.metadata || {}
  }

  const run = async () => {
    const base = server.replace(/\/$/, '')
    const queue = selectedFiles
    cancelRef.current = false
    setRunning(true)
    setProgress({ done: 0, total: queue.length, current: '' })

    const added = []
    const failed = []
    for (let i = 0; i < queue.length; i++) {
      if (cancelRef.current) break
      const file = queue[i]
      setProgress({ done: i, total: queue.length, current: file.name })
      try {
        let meta = {}
        if (derive) {
          // Metadata is a bonus — a file the LLM can't read is still worth adding.
          try { meta = await deriveFields(base, file) } catch { meta = {} }
        }
        const fd = new FormData()
        fd.append('file', file)
        ADMIN_FIELDS.forEach(f => {
          const v = meta[f.key]
          if (v != null && v !== '') fd.append(f.key, String(v))
        })
        if (!meta.tittel) fd.set('tittel', titleFromFilename(file.name))
        // No overwrite flag: a duplicate that slipped past the pre-filter is
        // reported back as failed rather than silently replacing what's there.
        const res = await uploadEntry(base, indexName, fd)
        const data = await readJson(res)
        if (data.entry) added.push(data.entry)
      } catch (e) {
        failed.push({ name: file.name, error: e.message })
      }
    }

    setProgress(p => ({ ...p, done: p.total, current: '' }))
    setRunning(false)
    setResult({ added: added.length, alreadyInList: skipped.length, failed, cancelled: cancelRef.current })
    if (added.length) onImported(added)
  }

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0

  if (running) {
    return (
      <div style={{ padding: '12px 14px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8 }}>
        <div style={{ fontSize: 13, color: C.text, fontWeight: 600, marginBottom: 6 }}>
          Legger til {Math.min(progress.done + 1, progress.total)} av {progress.total}
        </div>
        <div style={{ height: 6, borderRadius: 99, background: C.surface, overflow: 'hidden', marginBottom: 8 }}>
          <div style={{
            height: '100%', background: C.accent,
            transform: `scaleX(${pct / 100})`, transformOrigin: 'left',
            transition: 'transform .2s ease-out',
          }} />
        </div>
        <div style={{ fontSize: 12, color: C.textMute, marginBottom: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {progress.current}
        </div>
        <button onClick={() => { cancelRef.current = true }} style={btn.danger}>Avbryt</button>
      </div>
    )
  }

  if (result) {
    return (
      <div style={{ padding: '12px 14px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8 }}>
        <div style={{ fontSize: 13, color: C.text, fontWeight: 600, marginBottom: 6 }}>
          {result.cancelled ? 'Avbrutt' : 'Ferdig'}
        </div>
        <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6 }}>
          {result.added} lagt til
          {result.alreadyInList > 0 && ` · ${result.alreadyInList} fantes fra før`}
          {result.failed.length > 0 && ` · ${result.failed.length} feilet`}
        </div>
        {result.failed.length > 0 && (
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12, color: C.danger, lineHeight: 1.6, maxHeight: 140, overflowY: 'auto' }}>
            {result.failed.map((f, i) => <li key={i}>{f.name}: {f.error}</li>)}
          </ul>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <button onClick={onClose} style={btn.primary}>Lukk</button>
        </div>
      </div>
    )
  }

  return (
    <div style={{ padding: '12px 14px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8 }}>
      <div style={{ fontSize: 12, color: C.textFaint, marginBottom: 8 }}>
        Valgte {scanned} {scanned === 1 ? 'fil' : 'filer'}
        {unsupported > 0 && ` · ${unsupported} av andre formater enn PDF/DOCX/PPTX`}
      </div>

      {fresh.length === 0 ? (
        <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 10 }}>
          Ingen nye dokumenter å legge til.
          {skipped.length > 0 && ` Alle ${skipped.length} ligger allerede i listen.`}
        </div>
      ) : (
        <>
          <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 8 }}>
            <strong style={{ color: C.text }}>{selectedFiles.length}</strong> av {fresh.length} nye {fresh.length === 1 ? 'dokument' : 'dokumenter'} legges til.
            {skipped.length > 0 && ` ${skipped.length} ligger i listen fra før og hoppes over.`}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <span style={{ ...metaLabel }}>Dokumenter</span>
            <button onClick={() => setExcluded(new Set())} style={{ ...btn.ghost, padding: '2px 8px', fontSize: 11 }}>Velg alle</button>
            <button onClick={() => setExcluded(new Set(fresh.map(f => f.name)))} style={{ ...btn.ghost, padding: '2px 8px', fontSize: 11 }}>Ingen</button>
          </div>
          <div style={{ maxHeight: 220, overflowY: 'auto', marginBottom: 10, border: `1px solid ${C.border}`, borderRadius: 8, background: C.surface }}>
            {fresh.map(f => (
              <label key={f.name} style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '5px 10px',
                fontSize: 12.5, color: C.text, cursor: 'pointer',
              }}>
                <input type="checkbox" checked={!excluded.has(f.name)} onChange={() => toggleFile(f.name)} />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={f.name}>{f.name}</span>
                <span style={{ fontSize: 11, color: C.textFaint, flexShrink: 0 }}>{formatBytes(f.size)}</span>
              </label>
            ))}
          </div>
        </>
      )}

      {skipped.length > 0 && (
        <details style={{ marginBottom: 10 }}>
          <summary style={{ fontSize: 12, color: C.textFaint, cursor: 'pointer' }}>
            {skipped.length} ligger allerede i listen
          </summary>
          <div style={{ maxHeight: 120, overflowY: 'auto', marginTop: 6, fontSize: 12, color: C.textFaint, lineHeight: 1.7 }}>
            {skipped.map(n => <div key={n} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n}</div>)}
          </div>
        </details>
      )}

      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, color: C.textMute, cursor: 'pointer', marginBottom: 12 }}>
        <input type="checkbox" checked={derive} onChange={e => setDerive(e.target.checked)} style={{ marginTop: 2 }} />
        <span>
          Avled metadata med AI — leser hvert dokument og fyller ut tittel, segment, årstall
          og resten. Metadata avledes per dokument, og kan rettes i listen etterpå.
          {selectedFiles.length > 0 && ` Det blir ${selectedFiles.length} AI-kall.`}
        </span>
      </label>

      {selectedFiles.length > 20 && (
        <div style={{
          padding: '9px 12px', marginBottom: 10, borderRadius: 8,
          background: C.warnBg, border: `1px solid ${C.border}`,
          fontSize: 12.5, color: C.textMute, lineHeight: 1.6,
        }}>
          Dette er en stor import. Dokumentene lastes opp ett om gangen, og hvert
          av dem er lagret så snart det er lagt til — avbryter du underveis, eller
          faller nettforbindelsen, beholder du det som er kommet inn. Kjør importen
          på nytt etterpå, så hoppes de over automatisk.
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button onClick={run} disabled={!selectedFiles.length}
          style={{ ...btn.primary, ...(selectedFiles.length ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          {selectedFiles.length
            ? `Legg til ${selectedFiles.length} ${selectedFiles.length === 1 ? 'dokument' : 'dokumenter'}`
            : 'Ingen valgt'}
        </button>
        <button onClick={onClose} style={btn.ghost}>Avbryt</button>
      </div>
    </div>
  )
}
