import { useRef, useState } from 'react'
import { deleteEntry, deriveEntryMetadata, updateEntry, uploadEntry } from '../../api/adminDocs.js'
import { readJson } from '../../api/client.js'
import { TrashIcon } from '../../components/icons.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { Modal } from '../../components/Modal.jsx'
import { Tag } from '../../components/Tag.jsx'
import { DISCARD_EDIT } from '../../content/copy.js'
import { ADMIN_FIELDS } from '../../content/fields.js'
import { useCompact, useNarrow } from '../../hooks/useMediaQuery.js'
import { entryKey, entrySource } from '../../lib/keys.js'
import { safeHref } from '../../lib/url.js'
import { btn, inp } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'
import { LIST_COLUMNS } from './listLayout.js'

const CATEGORY_LIST_ID = 'dokumentkategori-forslag'

export function AdminEntryRow({ entry, server, indexName, onSaved, onDeleted, onChanged, editingKey, setEditingKey, unbuilt, categories }) {
  const [draft, setDraft] = useState(entry)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deriving, setDeriving] = useState(false)
  const [err, setErr] = useState('')
  const replaceInputRef = useRef(null)
  // Below 1024 px each document is a small card: title, its metadata on a line
  // below, and the buttons under that, instead of a row of six columns.
  const narrow = useNarrow()
  const card = useCompact()
  const metaCell = { fontSize: 12, color: C.textMute, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }

  const key = entryKey(entry)
  // Only one row edits at a time — driven by the parent's editingKey.
  const editing = editingKey === key

  const startEdit = () => { setDraft(entry); setEditingKey(key); setErr('') }
  const cancel    = () => { setEditingKey(null); setErr('') }

  // Derive metadata from the already-stored document (file or URL) and fill in
  // only the empty draft fields — never clobber what's already entered.
  const deriveMetadata = async () => {
    setDeriving(true); setErr('')
    try {
      const res = await deriveEntryMetadata(server.replace(/\/$/, ''), indexName, key)
      const data = await readJson(res)
      const m = data.metadata || {}
      setDraft(prev => {
        const next = { ...prev }
        for (const f of ADMIN_FIELDS) {
          const v = m[f.key]
          const empty = next[f.key] == null || next[f.key] === ''
          if (v != null && v !== '' && empty) next[f.key] = v
        }
        return next
      })
    } catch (e) {
      setErr(`Kunne ikke avlede metadata: ${e.message}`)
    } finally {
      setDeriving(false)
    }
  }

  // Replace a URL entry (e.g. one the server can't fetch because of a 403) with
  // an uploaded local copy. The backend carries over metadata and keeps the
  // original URL as kilde_url so citation links still work.
  const replaceWithFile = async (selFile) => {
    if (!selFile) return
    if (!confirm(`Erstatt URL-oppføringen «${entry.tittel || entrySource(entry)}» med filen «${selFile.name}»?\nDen opprinnelige URL-en beholdes som kilde_url for sitatlenker.`)) return
    setBusy(true); setErr('')
    try {
      const fd = new FormData()
      fd.append('file', selFile)
      fd.append('replace_key', key)
      const res = await uploadEntry(server.replace(/\/$/, ''), indexName, fd)
      await readJson(res)
      onChanged?.()
    } catch (e) { setErr(e.message); setBusy(false) }
  }

  const save = async () => {
    setBusy(true); setErr('')
    try {
      const res = await updateEntry(server.replace(/\/$/, ''), indexName, key, draft)
      const data = await readJson(res)
      setEditingKey(null)
      onSaved(data.entry)
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const remove = async () => {
    if (!confirm(`Slette «${entry.tittel || entrySource(entry)}» fra listen?\n(Innholdet forsvinner fra dokumentbanken neste gang du oppdaterer den. Selve filen blir liggende på serveren.)`)) return
    setBusy(true); setDeleting(true); setErr('')
    try {
      const res = await deleteEntry(server.replace(/\/$/, ''), indexName, key)
      await readJson(res)
      onDeleted(key)   // row unmounts here
    } catch (e) { setErr(e.message); setBusy(false); setDeleting(false) }
  }

  return (
    <tr style={{
      borderTop: `1px solid ${C.border}`, verticalAlign: 'top',
      opacity: deleting ? 0.5 : 1,
      background: deleting ? C.dangerBg : 'transparent',
      transition: 'opacity .15s',
    }}>
      <td colSpan={6} style={{ padding: 0 }}>
        <div style={{ padding: narrow ? '12px' : '10px 14px' }}>
          <div style={card
            ? { display: 'flex', flexDirection: 'column', gap: 6 }
            : { display: 'grid', gridTemplateColumns: LIST_COLUMNS, gap: 12, alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                {deleting && <span title="Slettes…" style={{ color: C.textFaint, flexShrink: 0 }}><TrashIcon size={14} /></span>}
                {unbuilt && !deleting && (
                  <span title="Ikke bygget inn i dokumentbanken ennå"><Tag tone="warn">Ikke bygget</Tag></span>
                )}
                <span style={{
                  fontSize: narrow ? 14 : 13, fontWeight: 500, color: C.text,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: card ? 'normal' : 'nowrap',
                  textDecoration: deleting ? 'line-through' : 'none',
                  ...(card ? { overflowWrap: 'anywhere' } : null),
                }}>
                  {entry.tittel || <span style={{ color: C.textFaint, fontStyle: 'italic' }}>uten tittel</span>}
                </span>
              </div>
              <div style={metaCell} title={entrySource(entry)}>
                {entry.url ? <Tag tone="accent">URL</Tag> : <Tag tone="neutral">FIL</Tag>}
                <span style={{ marginLeft: 6 }}>{entrySource(entry)}</span>
              </div>
              {/* Same order as the headings, which follow LIST_FILTERS. */}
              {card ? (
                <div style={{ ...metaCell, whiteSpace: 'normal' }}>
                  {[entry.dokumentkategori, entry.segment, entry.publisert_arstall].filter(v => v != null && v !== '').join(' · ') || 'Ingen kategori, segment eller årstall'}
                </div>
              ) : (
                <>
                  <div style={metaCell} title={entry.dokumentkategori || ''}>{entry.dokumentkategori || '—'}</div>
                  <div style={metaCell} title={entry.segment || ''}>{entry.segment || '—'}</div>
                  <div style={{ fontSize: 12, color: C.textMute }}>{entry.publisert_arstall ?? '—'}</div>
                </>
              )}
              <div style={{ display: 'flex', gap: 6, justifyContent: card ? 'flex-start' : 'flex-end', alignItems: 'center', flexWrap: 'wrap', marginTop: card ? 4 : 0 }}>
                {deleting && (
                  <span style={{ fontSize: 12, color: C.danger, fontWeight: 500, display: 'inline-flex', alignItems: 'center' }}>
                    Sletter<LoadingDots />
                  </span>
                )}
                {!deleting && !entry.url && (() => {
                  // The stored copy, not the original source: this is the file
                  // the analysis actually reads.
                  const src = `${server.replace(/\/$/, '')}/admin/file`
                    + `?index_name=${encodeURIComponent(indexName)}&key=${encodeURIComponent(key)}`
                  return (
                    <>
                      <button onClick={() => window.open(src, '_blank', 'noopener')} disabled={busy} style={btn.ghost}
                        title="Åpne dokumentet i nettleseren">Åpne ↗</button>
                      <a href={`${src}&download=1`} download
                        style={{ ...btn.ghost, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                        title="Last ned dokumentet">↓ Last ned</a>
                    </>
                  )
                })()}
                {!deleting && entry.url && (
                  <>
                    <button onClick={() => { if (safeHref(entry.url)) window.open(safeHref(entry.url), '_blank', 'noopener') }} disabled={busy} style={btn.ghost}
                      title="Åpne/last ned kilden i nettleseren">Last ned ↗</button>
                    <input ref={replaceInputRef} type="file" accept=".pdf,.docx,.pptx,.ppt" style={{ display: 'none' }}
                      onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; replaceWithFile(f) }} />
                    <button onClick={() => replaceInputRef.current?.click()} disabled={busy} style={btn.ghost}
                      title="Last opp en lokal kopi og erstatt denne URL-oppføringen (for kilder serveren ikke får hentet)">Erstatt med fil</button>
                  </>
                )}
                {!deleting && <button onClick={startEdit} disabled={busy} style={btn.ghost}>Rediger</button>}
                {!deleting && <button onClick={remove} disabled={busy} title="Slett fra listen"
            style={{ ...btn.danger, display: 'inline-flex', alignItems: 'center', gap: 6 }}><TrashIcon size={14} />Slett</button>}
              </div>
            </div>

          <Modal
            open={editing}
            // Closing mid-save would leave the row showing stale values, and
            // closing over unsaved edits asks first.
            onClose={() => {
              if (busy || deriving) return
              if (JSON.stringify(draft) !== JSON.stringify(entry) && !window.confirm(DISCARD_EDIT)) return
              cancel()
            }}
            title="Rediger dokument"
            subtitle={entrySource(entry)}
            width={720}>
              <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : '1fr 1fr', gap: '10px 14px' }}>
                {ADMIN_FIELDS.map(f => (
                  <div key={f.key} style={{ gridColumn: f.type === 'textarea' ? '1 / -1' : 'auto' }}>
                    <label style={{ display: 'block', fontSize: 11, color: C.textMute, marginBottom: 3, fontWeight: 500 }}>{f.label}</label>
                    {f.type === 'textarea' ? (
                      <textarea value={draft[f.key] ?? ''} rows={3}
                        onChange={e => setDraft({ ...draft, [f.key]: e.target.value })}
                        style={inp.textarea} />
                    ) : (
                      <input type={f.type} value={draft[f.key] ?? ''}
                        list={f.suggest ? CATEGORY_LIST_ID : undefined}
                        onChange={e => setDraft({ ...draft, [f.key]: f.type === 'number' ? (e.target.value === '' ? null : parseInt(e.target.value)) : e.target.value })}
                        style={inp.text} />
                    )}
                  </div>
                ))}
              </div>
              {/* Only the open dialog is mounted, so one fixed id is enough. */}
              <datalist id={CATEGORY_LIST_ID}>
                {(categories || []).map(c => <option key={c} value={c} />)}
              </datalist>
              {deriving && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 12, color: C.accent }}>
                  <LoadingDots /> Avleder metadata med AI…
                </div>
              )}
              {err && <div style={{ fontSize: 12, color: C.danger, marginTop: 8 }}>{err}</div>}
              <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
                <button onClick={deriveMetadata} disabled={busy || deriving}
                  title="Les dokumentet og fyll ut tomme metadatafelt med AI"
                  style={{ ...btn.ghost, ...(busy || deriving ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
                  {deriving ? 'Avleder…' : 'Avled metadata'}
                </button>
                <button onClick={save}   disabled={busy || deriving} style={btn.primary}>{busy ? 'Lagrer…' : 'Lagre'}</button>
                <button onClick={cancel} disabled={busy} style={btn.ghost}>Avbryt</button>
              </div>
          </Modal>
        </div>
      </td>
    </tr>
  )
}
