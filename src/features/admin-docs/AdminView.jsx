import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  addEntry, createIndex, deleteEntry, deleteIndex, fetchEntries, fetchEntriesWithRetry,
  fetchEntryStats, fetchPendingWithRetry, fetchReports, pollReindex, saveBankLabel, updateEntry,
} from '../../api/adminDocs.js'
import { ApiError, readJson } from '../../api/client.js'
import { useBankName } from '../../app/contexts.js'
import { BubbleIcon } from '../../components/icons.jsx'
import { InfoButton } from '../../components/InfoButton.jsx'
import { ListLoading } from '../../components/ListLoading.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { Modal } from '../../components/Modal.jsx'
import { StepSection } from '../../components/StepSection.jsx'
import { ADD_DOC_HELP } from '../../content/copy.js'
import { LIST_FILTERS, NO_LIST_FILTER, SOURCE_KINDS } from '../../content/fields.js'
import { downloadEntriesCsv } from '../../lib/csv.js'
import { bankKeyFromLabel, entryKey } from '../../lib/keys.js'
import { BLANK_VALUE, listFilterMatch } from '../../lib/listFilter.js'
import { defaultQueryTypeKeys, QUERY_TYPES } from '../../lib/registry.js'
import { btn, lockedWhile } from '../../theme/styles.js'
import { C, card } from '../../theme/theme.js'
import { AddEntryForm } from './AddEntryForm.jsx'
import { AddExistingReports } from './AddExistingReports.jsx'
import { AdminEntryRow } from './AdminEntryRow.jsx'
import { ExampleQuestions } from './ExampleQuestions.jsx'
import { LIST_COLUMNS } from './listLayout.js'
import { QueryTypePicker } from './QueryTypePicker.jsx'
import { ReindexPanel } from './ReindexPanel.jsx'
import { ReportPicker } from './ReportPicker.jsx'

// How long the URL download after creating a bank is followed, and how many
// failed polls in a row end it.
const MATERIALIZE_TIMEOUT_MS = 15 * 60 * 1000
const MATERIALIZE_MAX_FAILURES = 5

export function AdminView({ server, indexName, indexes, onSelectIndex, onBackToSearch, onIndexCreated, onIndexDeleted, onBankRenamed, onPendingChange, onBusyChange, registerRollback, onExamplesChanged, onDocsChanged }) {
  const bankName = useBankName()
  const [entries, setEntries] = useState(null)
  const [err, setErr] = useState('')
  const [adding, setAdding] = useState(false)
  // Key of the single row currently in edit mode (only one at a time).
  const [editingKey, setEditingKey] = useState(null)
  const [creatingIndex, setCreatingIndex] = useState(false)
  const [newIndexName, setNewIndexName] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [createErr, setCreateErr] = useState('')
  const [materializeStatus, setMaterializeStatus] = useState('')  // progress of URL→PDF download
  // Existing reports the new index can be seeded from.
  const [allReports, setAllReports] = useState(null)
  const [selectedKeys, setSelectedKeys] = useState(() => new Set())
  const [reportSearch, setReportSearch] = useState('')
  // Which analysetyper (query types) the new index should expose. Starts with
  // all of them; untick what this bank has no use for.
  const [selectedQTs, setSelectedQTs] = useState(() => new Set(defaultQueryTypeKeys()))

  // Load the catalogue of existing reports when the create-index form opens.
  useEffect(() => {
    if (!creatingIndex) return
    let cancelled = false
    setAllReports(null); setSelectedKeys(new Set()); setReportSearch('')
    setSelectedQTs(new Set(defaultQueryTypeKeys()))
    const base = server.replace(/\/$/, '')
    fetchReports(base)
      .then(readJson)
      .then(d => { if (!cancelled) setAllReports(d.reports || []) })
      .catch(() => { if (!cancelled) setAllReports([]) })
    return () => { cancelled = true }
  }, [creatingIndex, server])

  // Poll a materialize (URL→PDF) background job until it finishes, streaming a
  // human-readable status line. Resolves with the final summary, or with
  // { status: 'error' } once the job is gone, the server keeps failing or it
  // takes too long, or { status: 'cancelled' } when the panel goes away.
  const materializeStopRef = useRef(null)
  useEffect(() => () => materializeStopRef.current?.(), [])
  useEffect(() => { if (!creatingIndex) materializeStopRef.current?.() }, [creatingIndex])
  const pollMaterialize = (jobId) => new Promise((resolve) => {
    const base = server.replace(/\/$/, '')
    const deadline = Date.now() + MATERIALIZE_TIMEOUT_MS
    let last = 0
    let failures = 0
    let timer = null
    let finished = false
    let final = { status: 'done', converted: 0, failed: 0 }
    const finish = (summary) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      materializeStopRef.current = null
      resolve(summary)
    }
    materializeStopRef.current = () => finish({ status: 'cancelled' })
    const tick = async () => {
      if (finished) return
      try {
        const r = await pollReindex(base, encodeURIComponent(jobId), last)
        if (finished) return
        if (r.status === 404) {
          finish({ status: 'error', message: 'nedlastingsjobben finnes ikke lenger på serveren (den kan ha startet på nytt)' })
          return
        }
        const d = await readJson(r)
        if (finished) return
        failures = 0
        last = d.total ?? last
        for (const ev of (d.events || [])) {
          if (ev.event === 'start') setMaterializeStatus(`Laster ned ${ev.total} URL-kilde(r) som filer…`)
          else if (ev.event === 'entry_start') setMaterializeStatus(`Laster ned ${ev.index}/${ev.total}: ${ev.tittel || ev.url}`)
          else if (ev.event === 'entry_done') setMaterializeStatus(`Lastet ned ${ev.index}/${ev.total}: ${ev.tittel || ev.url}`)
          else if (ev.event === 'entry_failed') setMaterializeStatus(`Hoppet over ${ev.index}/${ev.total}: ${ev.tittel || ev.url}`)
          else if (ev.event === 'done') final = { status: 'done', converted: ev.converted || 0, failed: ev.failed || 0 }
          else if (ev.event === 'error') final = { status: 'error', message: ev.message }
        }
        if (d.status === 'done' || d.status === 'error') { finish(final); return }
      } catch (e) {
        // Transient (a 502 or a dropped connection) — retry a few times.
        if (++failures > MATERIALIZE_MAX_FAILURES) {
          finish({ status: 'error', message: `får ikke kontakt med serveren (${e.message})` })
          return
        }
      }
      if (Date.now() > deadline) {
        finish({ status: 'error', message: 'nedlastingen tok for lang tid. Den kan fortsatt pågå på serveren — åpne panelet igjen senere og se på listen' })
        return
      }
      timer = setTimeout(tick, 800)
    }
    tick()
  })

  const submitNewIndex = async (e) => {
    e?.preventDefault?.()
    const label = newIndexName.trim().split(/\s+/).join(' ')
    if (!label) { setCreateErr('Navn må fylles ut'); return }
    // The key names the bank's folders and files on the server, so it is kept
    // to [A-Za-z0-9_-]; what the user typed becomes the name people see.
    const name = bankKeyFromLabel(label)
    if (!name) {
      setCreateErr('Navnet må inneholde minst én bokstav eller ett tall')
      return
    }
    // The server reserves keys starting with «_» for its own use.
    if (name.startsWith('_')) {
      setCreateErr('Navnet kan ikke begynne med understrek (_).')
      return
    }
    setCreateBusy(true); setCreateErr(''); setMaterializeStatus('')
    try {
      const base = server.replace(/\/$/, '')
      const chosen = (allReports || []).filter(r => selectedKeys.has(r.key)).map(r => r.entry)
      const query_types = QUERY_TYPES.filter(qt => selectedQTs.has(qt.key)).map(qt => qt.key)
      const res  = await createIndex(base, { name, entries: chosen, query_types })
      const data = await readJson(res)

      if (label !== name) {
        const lres = await saveBankLabel(base, name, label)
        const ldata = await readJson(lres).catch(e => ({ error: e.message }))
        if (lres.ok) {
          onBankRenamed?.(name, ldata.label)
        } else {
          onIndexCreated?.(name)
          setCreateErr(`Dokumentbanken ble opprettet som «${name}», men visningsnavnet kunne ikke lagres: ${ldata.error || lres.statusText}`)
          return  // keep the dialog open so the message is visible
        }
      }

      // Seeded URL sources are downloaded into data/<index>/ as PDFs in the
      // background. Show progress, then finalize. The index exists regardless.
      if (data.materialize_job_id) {
        setMaterializeStatus('Forbereder nedlasting av URL-kilder…')
        const summary = await pollMaterialize(data.materialize_job_id)
        onIndexCreated?.(name)
        if (summary.status === 'cancelled') return
        if (summary.status === 'error') {
          setCreateErr(`Dokumentbanken ble opprettet, men nedlasting av URL-kilder feilet: ${summary.message}`)
          setMaterializeStatus('')
          return  // keep the dialog open so the message is visible
        }
        if (summary.failed > 0) {
          setMaterializeStatus(`Dokumentbanken ble opprettet. ${summary.converted} kilde(r) lastet ned, ${summary.failed} feilet (utilgjengelige for serveren — beholdes som URL). Bygg den med «Oppdater dokumentbanken».`)
          return  // keep the dialog open so the summary is visible
        }
      } else {
        onIndexCreated?.(name)
      }
      setCreatingIndex(false); setNewIndexName(''); setMaterializeStatus('')
    } catch (e) {
      setCreateErr(e.message)
    } finally {
      setCreateBusy(false)
    }
  }

  // What the next build would change, straight from the server's ingest
  // manifest. Session state would be a poorer answer: it can't see documents
  // left unbuilt in an earlier session, and would call a never-built bank
  // "unchanged".
  const [unbuiltKeys, setUnbuiltKeys] = useState(() => new Set())
  const [toPrune, setToPrune] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [waiting, setWaiting] = useState('')

  const [seedOpen, setSeedOpen] = useState(false)

  // Deleting a bank: open, the name typed to confirm, and the in-flight state.
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteName, setDeleteName] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteErr, setDeleteErr]   = useState('')

  // Renaming a bank changes only the name people see; its key stays, since it
  // names the folders and file paths the bank is stored under.
  const [renameOpen, setRenameOpen]   = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [renameBusy, setRenameBusy]   = useState(false)
  const [renameErr, setRenameErr]     = useState('')

  const renameBank = async (e) => {
    e.preventDefault()
    setRenameBusy(true); setRenameErr('')
    try {
      const base = server.replace(/\/$/, '')
      const res = await saveBankLabel(base, indexName, renameValue)
      const data = await readJson(res)
      onBankRenamed?.(indexName, data.label)
      setRenameOpen(false)
    } catch (err) {
      setRenameErr(err.message)
    } finally {
      setRenameBusy(false)
    }
  }

  const deleteBank = async () => {
    setDeleteBusy(true); setDeleteErr('')
    try {
      const base = server.replace(/\/$/, '')
      const res = await deleteIndex(base, indexName)
      const data = await readJson(res)
      setDeleteOpen(false)
      setDeleteName('')
      // The bank is gone, so nothing about it is pending any more.
      onPendingChange?.(false)
      baselineRef.current = null
      const kept = data.removed?.kept_files || 0
      if (kept > 0) {
        window.alert(`«${bankName(indexName)}» er slettet. ${kept} ${kept === 1 ? 'fil ble' : 'filer ble'} `
          + 'beholdt på serveren fordi andre dokumentbanker bruker dem.')
      }
      onIndexDeleted?.(indexName, data.removed)
    } catch (e) {
      setDeleteErr(e.message)
    } finally {
      setDeleteBusy(false)
    }
  }

  const refreshPending = useCallback(async () => {
    if (!indexName) { setUnbuiltKeys(new Set()); setToPrune(0); return }
    try {
      const base = server.replace(/\/$/, '')
      const res = await fetchPendingWithRetry(base, indexName)
      if (!res?.ok) return
      const data = await readJson(res)
      setUnbuiltKeys(new Set(data.to_ingest || []))
      setToPrune(data.to_prune || 0)
    } catch { /* the panel still works without the flags */ }
  }, [server, indexName])

  const load = useCallback(async () => {
    // No bank at all — after deleting the last one. Show an empty list rather
    // than leaving the previous bank's rows on screen.
    // Only the latest request may touch state: a slow answer for the bank the
    // user just left must not land on (or become the snapshot of) this one.
    const seq = ++loadSeqRef.current
    const stale = () => seq !== loadSeqRef.current
    if (!indexName) { setEntries([]); setListLoading(false); setErr(''); return }
    const forIndex = indexName
    setErr('')
    setWaiting('')
    setListLoading(true)
    try {
      const base = server.replace(/\/$/, '')
      const res = await fetchEntriesWithRetry(base, forIndex,
        { onWait: (i, n) => { if (!stale()) setWaiting(`Får ikke kontakt med serveren — prøver igjen (${i}/${n})…`) } },
      )
      const data = await readJson(res).catch(e => e)
      if (stale()) return
      if (data instanceof Error) throw data
      const list = data.entries || []
      // The first list we see is the committed state. Closing without building
      // restores it, so the panel behaves like an edit session you can discard.
      // The snapshot carries its bank so a rollback can refuse any other.
      if (baselineRef.current === null) baselineRef.current = { index: forIndex, list }
      setEntries(list)
      setWaiting('')
    } catch (e) {
      if (stale()) return
      // The browser's own wording for an unreachable host says nothing useful.
      const offline = e instanceof ApiError && e.status === 0
      setErr(offline
        ? 'Får ikke kontakt med serveren. Den kan fortsatt være i ferd med å starte — prøv igjen om litt.'
        : e.message)
      setEntries([])
      setWaiting('')
    }
    finally { if (!stale()) setListLoading(false) }
  }, [server, indexName])

  // Switching bank starts a fresh session: the snapshot below belongs to one
  // list only, and reusing it across banks would restore the wrong documents.
  useEffect(() => {
    baselineRef.current = null
    touchedRef.current = new Set()
    setDirty(false)
  }, [indexName])

  useEffect(() => { load() }, [load])

  // Every mutation replaces the entries array, so this covers adds, edits and
  // deletes without each call site having to remember.
  useEffect(() => { refreshPending() }, [entries, refreshPending])

  // Undo the list changes this session made (adds, imports and deletes) since
  // the panel opened. Only the keys this session touched are considered, so
  // documents another admin added or edited meanwhile are left alone, and
  // metadata edits (which apply at once, see handleSaved) are kept.
  // Returns { ok, message }: the caller reports a failure instead of leaving.
  const rollback = useCallback(async () => {
    const snap = baselineRef.current
    const touched = [...touchedRef.current]
    if (!touched.length) return { ok: true }
    if (!snap || snap.index !== indexName) {
      return {
        ok: false,
        message: 'Endringene ble ikke angret: panelet vet ikke sikkert hvordan listen '
          + `i «${indexName}» så ut da du startet. Ingenting er endret på serveren. `
          + 'Kontroller listen, og kjør «Bygg dokumentbanken» eller rett opp for hånd.',
      }
    }
    const target = snap.index
    const base = server.replace(/\/$/, '')

    let current
    try {
      const res = await fetchEntries(base, target)
      const data = await readJson(res)
      current = data.entries || []
    } catch (e) {
      return {
        ok: false,
        message: `Kunne ikke hente dokumentlisten for å angre endringene (${e.message}). `
          + 'Ingenting er angret. Prøv å lukke panelet igjen om litt.',
      }
    }

    const baseMap = new Map(snap.list.map(e => [entryKey(e), e]))
    const curMap  = new Map(current.map(e => [entryKey(e), e]))
    const jobs = []
    for (const key of touched) {
      const was = baseMap.get(key)
      const now = curMap.get(key)
      if (now && !was) jobs.push({ kind: 'del', key, label: now.tittel || key })
      else if (was && !now) jobs.push({ kind: 'add', key, entry: was, label: was.tittel || key })
      // Deleted and added again under the same key (the same file name): put
      // the original entry back over the replacement.
      else if (was && now && JSON.stringify(was) !== JSON.stringify(now)) {
        jobs.push({ kind: 'put', key, entry: was, label: was.tittel || key })
      }
    }
    if (!jobs.length) { touchedRef.current = new Set(); return { ok: true } }

    const failed = []
    setRestoring({ done: 0, total: jobs.length })
    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i]
      setRestoring({ done: i, total: jobs.length })
      try {
        const res = job.kind === 'del'
          ? await deleteEntry(base, target, job.key)
          : job.kind === 'put'
            ? await updateEntry(base, target, job.key, job.entry)
            : await addEntry(base, target, job.entry)
        // Already undone (by an earlier attempt or another admin): the entry is
        // gone (404 on delete) or back (409 on re-add).
        const alreadyDone = (job.kind === 'del' && res.status === 404)
          || (job.kind === 'add' && res.status === 409)
        if (!res.ok && !alreadyDone) throw new Error(res.statusText || `HTTP ${res.status}`)
        touchedRef.current.delete(job.key)
      } catch {
        // Keep going — a partial restore beats stopping halfway — but say so.
        failed.push(job.label)
      }
    }
    setRestoring(null)
    // An upload under an existing file name replaced the file on the server;
    // the entry is back, but the file may be the new one.
    const replaced = jobs.filter(j => j.kind === 'put' && !failed.includes(j.label)).map(j => j.label)
    const notice = replaced.length
      ? 'Oppføringene er satt tilbake. Merk: disse ble lastet opp på nytt med samme filnavn, '
        + 'og filen på serveren kan være den nye:\n' + replaced.map(t => `• ${t}`).join('\n')
      : ''
    if (!failed.length) return { ok: true, notice }
    load()
    return {
      ok: false,
      message: `${failed.length} av ${jobs.length} endringer kunne ikke angres:\n`
        + failed.map(t => `• ${t}`).join('\n')
        + '\n\nPanelet blir stående åpent. Kontroller listen og prøv igjen.',
    }
  }, [server, indexName, load])

  // App owns the close button and the confirm, so it needs a handle on this.
  useEffect(() => {
    if (!registerRollback) return
    registerRollback(rollback)
    return () => registerRollback(null)
  }, [registerRollback, rollback])

  // The file picker runs first, straight off the button click, and its result
  // seeds the form — so adding a document never starts on an empty screen.
  const addFilesRef = useRef(null)
  const [pendingFiles, setPendingFiles] = useState(null)
  // AddEntryForm reads its files once, on mount — a fresh pick has to remount it.
  const [pickSeq, setPickSeq] = useState(0)
  // The OS file dialog can take a moment to appear, and .click() returns long
  // before it does — without this the button looks like it ignored the press.
  const [picking, setPicking] = useState(false)

  // The dialog closing is the only reliable end signal across browsers:
  // `cancel` isn't fired everywhere, but the window always regains focus. The
  // delay lets a file selection's own change event settle first.
  useEffect(() => {
    if (!picking) return
    let timer = null
    const onFocus = () => { timer = setTimeout(() => setPicking(false), 500) }
    window.addEventListener('focus', onFocus)
    // If the dialog never opened, the window never lost focus and no focus
    // event is coming — release the button rather than leave it stuck.
    const failsafe = setTimeout(() => setPicking(false), 60000)
    return () => {
      window.removeEventListener('focus', onFocus)
      clearTimeout(failsafe)
      if (timer) clearTimeout(timer)
    }
  }, [picking])

  const selectIndex = (name) => {
    if (name === indexName) return
    if (dirty && !window.confirm(
      `Endringene i «${indexName}» er ikke bygget inn i dokumentbanken.\n\n`
      + 'Bytter du nå, blir de stående som de er — de kan ikke angres senere.\n\n'
      + 'Bytte dokumentbank likevel?'
    )) return
    onPendingChange?.(false)
    onSelectIndex?.(name)
  }

  // The committed list, captured on first load as { index, list } — see rollback().
  const baselineRef = useRef(null)
  // Keys this session added or deleted: the only ones rollback() may touch.
  const touchedRef = useRef(new Set())
  const loadSeqRef = useRef(0)
  // Which long job is running, if any: 'build' | 'import'. Everything outside
  // the running job is locked so the two can't be started against each other.
  const [runningJob, setRunningJob] = useState(null)
  const onBuildBusy  = useCallback(b => setRunningJob(b ? 'build' : null), [])
  const onImportBusy = useCallback(b => setRunningJob(b ? 'import' : null), [])
  useEffect(() => { onBusyChange?.(!!runningJob) }, [runningJob, onBusyChange])

  // Mirrors what we've told App: changes the build hasn't picked up yet.
  const [dirty, setDirty] = useState(false)
  const markDirty = () => { setDirty(true); onPendingChange?.(true) }
  const [restoring, setRestoring] = useState(null)   // { done, total }

  // Metadata is labels, not text: the server writes an edit straight onto the
  // document's nodes, so it applies at once and nothing is left for the build.
  const handleSaved   = (updated) => {
    setEntries(es => es.map(e => entryKey(e) === entryKey(updated) ? updated : e))
  }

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

  // The categories this bank already uses, offered while editing so the values
  // stay consistent without being locked to a fixed list.
  const categories = useMemo(() => [...new Set(
    (entries || []).map(e => (e.dokumentkategori || '').trim()).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b, 'no')), [entries])
  const handleDeleted = (key) => {
    touchedRef.current.add(key)
    setEntries(es => es.filter(e => entryKey(e) !== key))
    // The document leaves the dokumentbank on the next build, so until then
    // this is a pending change like any other.
    markDirty()
  }

  const markNew = () => markDirty()
  const handleImported = (added)  => {
    for (const e of added) touchedRef.current.add(entryKey(e))
    setEntries(es => [...(es || []), ...added]); markNew()
  }

  return (
    <div>
      {restoring && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 500,
          background: 'rgba(15,23,42,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{ ...card, padding: '1.25rem 1.5rem', width: 'min(380px, 86vw)', textAlign: 'center' }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 8 }}>
              Tilbakestiller listen<LoadingDots />
            </div>
            <div style={{ fontSize: 12.5, color: C.textMute }}>
              {restoring.done} av {restoring.total} endringer angret
            </div>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ fontSize: 20, fontWeight: 600, color: C.text }}>Administrer dokumentbank</div>
            <InfoButton
              title="Legge til et dokument"
              paragraphs={ADD_DOC_HELP.intro}
              steps={ADD_DOC_HELP.steps}
              footnote={ADD_DOC_HELP.footnote}
            />
          </div>
        </div>
        <button onClick={onBackToSearch} title="Lukk" aria-label="Lukk" disabled={!!runningJob} style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: 28, height: 28, fontSize: 17, lineHeight: 1,
          flexShrink: 0, cursor: runningJob ? 'not-allowed' : 'pointer',
          opacity: runningJob ? 0.4 : 1,
        }}>×</button>
      </div>

      {/* Hidden while the new-bank form is up: picking a different bank there
          has no bearing on the one being created. */}
      {!creatingIndex && (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16, ...lockedWhile(!!runningJob) }} inert={!!runningJob || undefined} aria-disabled={!!runningJob || undefined}>
        <label htmlFor="admin-index" style={{ fontSize: 13, color: C.textMute }}>Dokumentbank:</label>
        <select
          id="admin-index"
          value={indexName || ''}
          onChange={e => selectIndex(e.target.value)}
          disabled={!indexes?.length}
          style={{
            padding: '6px 10px', fontSize: 13, fontFamily: 'inherit', fontWeight: 600,
            border: `1px solid ${C.border}`, borderRadius: 8,
            background: C.surface, color: C.text, cursor: 'pointer', maxWidth: 320,
          }}>
          {!indexName && <option value="">—</option>}
          {(indexes || []).map(n => <option key={n} value={n}>{bankName(n)}</option>)}
        </select>
        <span style={{ fontSize: 13, color: C.textFaint }}>
          {entries == null ? '' : `${entries.length} oppføringer`}
        </span>
        <button
          onClick={() => { setRenameOpen(true); setRenameValue(bankName(indexName)); setRenameErr('') }}
          disabled={!indexName}
          title={indexName ? 'Endre navnet dokumentbanken vises med' : 'Ingen dokumentbank valgt'}
          style={{ ...btn.ghost, ...(indexName ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          Gi nytt navn
        </button>
        <button onClick={() => { setCreatingIndex(true); setCreateErr(''); setNewIndexName('') }} style={btn.ghost}>+ Ny dokumentbank</button>
        <button
          onClick={() => { setDeleteOpen(true); setDeleteName(''); setDeleteErr('') }}
          disabled={!indexName}
          title={indexName ? `Slett «${bankName(indexName)}» permanent` : 'Ingen dokumentbank valgt'}
          style={{ ...btn.danger, ...(indexName ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          Slett dokumentbank
        </button>
      </div>
      )}

      <Modal
        open={renameOpen}
        onClose={() => { if (!renameBusy) setRenameOpen(false) }}
        title="Gi nytt navn"
        subtitle={bankName(indexName)}
        width={460}>
        <form onSubmit={renameBank}>
          <label htmlFor="rename-bank" style={{ display: 'block', fontSize: 13, color: C.textMute, marginBottom: 6 }}>
            Navnet dokumentbanken vises med:
          </label>
          <input
            id="rename-bank"
            autoFocus
            value={renameValue}
            onChange={e => setRenameValue(e.target.value)}
            disabled={renameBusy}
            maxLength={80}
            style={{
              width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
              border: `1.5px solid ${C.borderHi}`, background: C.surface, color: C.text,
              fontSize: 14, fontFamily: 'inherit', outline: 'none',
            }}
          />
          <div style={{ fontSize: 11.5, color: C.textFaint, marginTop: 6, lineHeight: 1.5 }}>
            Den tekniske nøkkelen <code>{indexName}</code> beholdes, så dokumenter, filer og tidligere
            analyser henger fortsatt sammen. Tomt felt gir banken nøkkelen som navn igjen.
          </div>
          {renameErr && <div style={{ fontSize: 12, color: C.danger, marginTop: 10 }}>{renameErr}</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
            <button type="submit" disabled={renameBusy} style={btn.primary}>
              {renameBusy ? <>Lagrer<LoadingDots /></> : 'Lagre'}
            </button>
            <button type="button" onClick={() => setRenameOpen(false)} disabled={renameBusy} style={btn.ghost}>Avbryt</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={seedOpen}
        onClose={() => setSeedOpen(false)}
        title="Legg til eksisterende rapporter"
        subtitle={bankName(indexName)}
        width={640}>
        {seedOpen && (
          <AddExistingReports
            server={server}
            indexName={indexName}
            entries={entries}
            onAdded={handleImported}
            onClose={() => setSeedOpen(false)}
          />
        )}
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => { if (!deleteBusy) setDeleteOpen(false) }}
        title="Slett dokumentbank"
        subtitle={bankName(indexName)}
        width={520}>
        <div style={{
          padding: '10px 12px', borderRadius: 8, marginBottom: 14,
          background: C.dangerBg, border: `1px solid ${C.danger}`,
          fontSize: 13, color: C.text, lineHeight: 1.6,
        }}>
          <strong>Dette kan ikke angres.</strong> Alt som hører til «{bankName(indexName)}» slettes permanent:
          <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
            <li>{entries == null ? 'alle' : entries.length} oppføringer i dokumentlisten</li>
            <li>opplastede filer på serveren som ingen annen dokumentbank bruker</li>
            <li>den bygde dokumentbanken (vektorindeksen) og kopiene i skylagringen</li>
          </ul>
        </div>

        <label htmlFor="delete-confirm" style={{ display: 'block', fontSize: 13, color: C.textMute, marginBottom: 6 }}>
          Skriv <strong style={{ color: C.text }}>{indexName}</strong> for å bekrefte:
        </label>
        <input
          id="delete-confirm"
          autoFocus
          value={deleteName}
          onChange={e => setDeleteName(e.target.value)}
          disabled={deleteBusy}
          spellCheck={false}
          style={{
            width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
            border: `1.5px solid ${C.borderHi}`, background: C.surface, color: C.text,
            fontSize: 14, fontFamily: 'monospace', outline: 'none',
          }}
        />

        {deleteErr && <div style={{ fontSize: 12, color: C.danger, marginTop: 10 }}>{deleteErr}</div>}

        <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
          <button
            onClick={deleteBank}
            disabled={deleteBusy || deleteName !== indexName}
            style={{
              ...btn.danger,
              ...(deleteBusy || deleteName !== indexName
                ? { opacity: 0.5, cursor: 'not-allowed' }
                : { background: C.danger, color: '#fff', borderColor: C.danger }),
            }}>
            {deleteBusy ? <>Sletter<LoadingDots /></> : 'Slett permanent'}
          </button>
          <button onClick={() => setDeleteOpen(false)} disabled={deleteBusy} style={btn.ghost}>Avbryt</button>
        </div>
      </Modal>

      {creatingIndex && (
        <form onSubmit={submitNewIndex} style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 8 }}>Ny dokumentbank</div>
          <div style={{ fontSize: 12, color: C.textMute, marginBottom: 10 }}>
            Gi dokumentbanken et navn, velg hvilke analyser den skal tilby, og eventuelt
            rapporter den skal inneholde fra eksisterende rapporter. Bygg den med «Oppdater dokumentbanken» etterpå.
          </div>
          <input
            autoFocus
            value={newIndexName}
            onChange={(e) => setNewIndexName(e.target.value)}
            placeholder="f.eks. Helsenorge-artikler"
            disabled={createBusy}
            style={{
              width: '100%', padding: '8px 10px', fontSize: 13, fontFamily: 'inherit',
              border: `1px solid ${C.border}`, borderRadius: 6, background: C.surface, color: C.text,
              marginBottom: 12,
            }}
          />

          {/* Pick which analysetyper this index should expose */}
          <QueryTypePicker
            selected={selectedQTs}
            onToggle={(key) => setSelectedQTs(prev => {
              const next = new Set(prev)
              if (next.has(key)) next.delete(key); else next.add(key)
              return next
            })}
          />

          {/* Pick existing reports to seed the index with */}
          <ReportPicker
            reports={allReports}
            selected={selectedKeys}
            search={reportSearch}
            onSearch={setReportSearch}
            onToggle={(key) => setSelectedKeys(prev => {
              const next = new Set(prev)
              if (next.has(key)) next.delete(key); else next.add(key)
              return next
            })}
            onSelectAll={(keys) => setSelectedKeys(new Set(keys))}
            onClear={() => setSelectedKeys(new Set())}
          />

          {createErr && <div style={{ fontSize: 12, color: C.danger, margin: '8px 0' }}>{createErr}</div>}
          {materializeStatus && <div style={{ fontSize: 12, color: C.textMute, margin: '8px 0' }}>{materializeStatus}</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button type="submit" disabled={createBusy} style={btn.primary}>
              {createBusy ? (materializeStatus ? 'Laster ned kilder…' : 'Oppretter…') : (selectedKeys.size ? `Opprett med ${selectedKeys.size} rapport(er)` : 'Opprett')}
            </button>
            <button type="button" onClick={() => { setCreatingIndex(false); setMaterializeStatus('') }} disabled={createBusy} style={btn.ghost}>
              {(!createBusy && (materializeStatus || createErr)) ? 'Lukk' : 'Avbryt'}
            </button>
          </div>
        </form>
      )}

      {/* Original-index editing — hidden while the new-index dialog is open so
          "Ny dokumentbank" shows only its own form. */}
      {!creatingIndex && (
        <>
          <StepSection
            locked={runningJob === 'build'}
            step={1}
            title="Registrer dokumentene"
            description="Legg til, rediger og slett oppføringer i listen. Her lagres dokumentet og metadataene om det — innholdet blir ikke søkbart før steg 2 er kjørt."
            action={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
                <input
                  ref={addFilesRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.pptx,.ppt"
                  style={{ display: 'none' }}
                  onChange={e => {
                    const picked = Array.from(e.target.files || [])
                    e.target.value = ''
                    setPicking(false)
                    if (picked.length) {
                      setPendingFiles(picked)
                      setPickSeq(n => n + 1)
                      setAdding(true)
                    }
                  }}
                  onCancel={() => setPicking(false)}
                />
                <button
                  onClick={() => { setPicking(true); addFilesRef.current?.click() }}
                  disabled={picking || !indexName}
                  style={{
                    ...btn.primary,
                    ...(picking ? { opacity: 0.7, cursor: 'wait' } : {}),
                    ...(!indexName ? { opacity: 0.5, cursor: 'not-allowed' } : {}),
                  }}>
                  {picking ? <>Åpner filvelger<LoadingDots /></> : '+ Legg til dokument(er)'}
                </button>
                <button
                  onClick={() => setSeedOpen(true)}
                  disabled={!indexName}
                  title="Hent inn dokumenter som allerede finnes i andre dokumentbanker"
                  style={{ ...btn.ghost, ...(indexName ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
                  + Fra andre dokumentbanker
                </button>
              </div>
            }>
            {adding && (
              <AddEntryForm key={pickSeq} server={server} indexName={indexName} entries={entries}
                initialFiles={pendingFiles}
                onBusyChange={onImportBusy}
                onImported={handleImported}
                onClose={() => { setAdding(false); setPendingFiles(null) }} />
            )}

            {waiting && !err && (
              <div style={{
                ...card, padding: '0.75rem 1rem', marginBottom: 12,
                fontSize: 13, color: C.textMute, display: 'flex', alignItems: 'center', gap: 8,
              }}>
                <LoadingDots />{waiting}
              </div>
            )}
            {err && (
              <div style={{ ...card, padding: '0.75rem 1rem', marginBottom: 12, fontSize: 13, color: C.danger, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <span>Feil ved lasting: {err}</span>
                <button onClick={load} style={btn.ghost}>Prøv igjen</button>
              </div>
            )}

            <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '10px 14px', background: C.bg, borderBottom: `1px solid ${C.border}`,
                display: 'grid', gridTemplateColumns: LIST_COLUMNS, gap: 12, fontSize: 12, color: C.textMute, fontWeight: 500 }}>
                {LIST_FILTERS.map(f => {
                  const on = !!listFilter[f.key]
                  const set = e => setListFilter(prev => ({ ...prev, [f.key]: e.target.value }))
                  // The heading is uppercase with letter-spacing; the control
                  // inside it opts out, or the values become hard to read.
                  const control = {
                    width: '100%', marginTop: 5, padding: '3px 4px', boxSizing: 'border-box',
                    fontSize: 11.5, fontFamily: 'inherit', fontWeight: 500,
                    textTransform: 'none', letterSpacing: 0,
                    border: `1px solid ${on ? C.accent : C.border}`,
                    borderRadius: 6, background: C.surface,
                    color: on ? C.accent : C.text,
                  }
                  return (
                    <div key={f.key}>
                      <div>{f.label}</div>
                      {f.kind === 'text' ? (
                        <input
                          type="search"
                          value={listFilter[f.key]}
                          onChange={set}
                          disabled={!entries?.length}
                          placeholder="Søk…"
                          aria-label={`Søk i ${f.label.toLowerCase()}`}
                          title={`Vis bare dokumenter med dette i ${f.label.toLowerCase()}`}
                          style={control}
                        />
                      ) : (
                        <select
                          value={listFilter[f.key]}
                          onChange={set}
                          disabled={!entries?.length}
                          aria-label={`Filtrer på ${f.label.toLowerCase()}`}
                          title={`Filtrer listen på ${f.label.toLowerCase()}`}
                          style={{ ...control, cursor: entries?.length ? 'pointer' : 'not-allowed' }}>
                          <option value="">Alle</option>
                          {f.kind === 'source'
                            ? SOURCE_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)
                            : filterValues[f.key].values.map(v => <option key={v} value={v}>{v}</option>)}
                          {f.kind === 'value' && filterValues[f.key].blanks && (
                            <option value={BLANK_VALUE}>(ikke satt)</option>
                          )}
                        </select>
                      )}
                    </div>
                  )
                })}
                <div style={{ textAlign: 'right' }}>Handling</div>
              </div>
              {listLoading && entries != null && (
                <div style={{
                  padding: '8px 14px', borderBottom: `1px solid ${C.border}`,
                  background: C.accentBg, fontSize: 12.5, color: C.accent, fontWeight: 500,
                  display: 'flex', alignItems: 'center',
                }}>
                  Oppdaterer listen<LoadingDots />
                </div>
              )}
              {entries == null ? (
                <ListLoading />
              ) : entries.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: C.textFaint }}>Ingen oppføringer ennå.</div>
              ) : shownEntries.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: C.textFaint }}>
                  Ingen dokumenter passer filteret.{' '}
                  <button onClick={() => setListFilter(NO_LIST_FILTER)} style={{
                    background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                    color: C.accent, fontSize: 13, fontFamily: 'inherit', textDecoration: 'underline',
                  }}>Nullstill filteret</button>
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <tbody>
                    {shownEntries.map((entry, i) => (
                      <AdminEntryRow key={entryKey(entry) || i}
                        entry={entry} server={server} indexName={indexName}
                        onSaved={handleSaved} onDeleted={handleDeleted} onChanged={load}
                        editingKey={editingKey} setEditingKey={setEditingKey}
                        categories={categories}
                        unbuilt={unbuiltKeys.has(entryKey(entry))} />
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, color: C.textMute }}>
                  {filterActive
                    ? `Viser ${shownEntries.length} av ${entries?.length ?? 0} dokumenter`
                    : `${shownEntries.length} ${shownEntries.length === 1 ? 'dokument' : 'dokumenter'}`}
                  {shownPages.sum > 0 && (
                    ` · anslagsvis ${shownPages.sum.toLocaleString('nb-NO')} sider`
                  )}
                  {shownPages.unknown > 0 && shownEntries.length > 0 && (
                    shownPages.sum > 0
                      ? ` (uten sidetall: ${shownPages.unknown})`
                      : ' · sidetall kommer når dokumentbanken er bygget'
                  )}
                </span>
                {filterActive && (
                  <button onClick={() => setListFilter(NO_LIST_FILTER)} style={btn.ghost}>Nullstill filter</button>
                )}
              </div>
              <button
                onClick={() => downloadEntriesCsv(shownEntries, indexName)}
                disabled={shownEntries.length === 0}
                title={filterActive
                  ? `Last ned de ${shownEntries.length} dokumentene filteret viser, som CSV`
                  : 'Last ned listen som CSV — klar for import som Teams-/Microsoft-liste'}
                style={{ ...btn.ghost, ...(shownEntries.length ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
                ⭳ Eksporter {filterActive ? 'utvalget' : 'listen'} til CSV
              </button>
            </div>
          </StepSection>

          <StepSection
            locked={runningJob === 'import'}
            step={2}
            title="Bygg dokumentbanken"
            description="Her tas endringene i listen i bruk: nye dokumenter leses, deles opp i tekstbiter og bygges inn i vektorindeksen, og slettede dokumenter fjernes fra den. Først når dette er gjort gjelder listen for analysene."
          >
            <ReindexPanel server={server} indexName={indexName}
              onBusyChange={onBuildBusy}
              onRepaired={refreshPending}
              toIngest={unbuiltKeys.size} toPrune={toPrune}
              onDone={() => {
                setAdding(false)
                setPendingFiles(null)
                setDirty(false)
                onPendingChange?.(false)
                baselineRef.current = null   // the build commits this list
                touchedRef.current = new Set()
                load()
                refreshPending()
                // The bank changed — refresh the analyses' filter list so a
                // just-built document shows up when the user goes back.
                onDocsChanged?.()
              }} />
          </StepSection>

          <StepSection
            locked={!!runningJob}
            muted
            step={<BubbleIcon />}
            title="Eksempelspørsmål"
            description="Forslagene som vises på en tom analyseskjerm for denne banken. De lagres for seg og krever ingen ny bygging. Lar du listen stå tom, vises standardspørsmålene."
          >
            {indexName
              ? <ExampleQuestions key={indexName} server={server} indexName={indexName} onChanged={onExamplesChanged} />
              : <div style={{ fontSize: 12.5, color: C.textFaint }}>Velg en dokumentbank først.</div>}
          </StepSection>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4, ...lockedWhile(!!runningJob) }} inert={!!runningJob || undefined} aria-disabled={!!runningJob || undefined}>
            <button onClick={onBackToSearch} style={btn.ghost} title="Lukk">Lukk og gå til analysen</button>
          </div>
        </>
      )}
    </div>
  )
}
