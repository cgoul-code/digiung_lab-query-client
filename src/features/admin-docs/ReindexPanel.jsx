import { useEffect, useMemo, useRef, useState } from 'react'
import { backfillManifest, pollReindex, startReindex } from '../../api/adminDocs.js'
import { readJson } from '../../api/client.js'
import { InfoButton } from '../../components/InfoButton.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { REINDEX_INFO } from '../../content/copy.js'
import { formatEta } from '../../lib/format.js'
import { btn } from '../../theme/styles.js'
import { C, card } from '../../theme/theme.js'

export function ReindexPanel({ server, indexName, onDone, onBusyChange, onRepaired, toIngest = 0, toPrune = 0 }) {
  const [job, setJob] = useState(null)  // {status, events[]}
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [docFilter, setDocFilter] = useState('all')   // 'all' | 'new' | 'skipped' | 'failed'
  const [interrupted, setInterrupted] = useState(false)
  // Set when «Bygg» found a build of this bank already running and follows it.
  const [attached, setAttached] = useState(false)

  // Repairing the ingest manifest: a bank built before the manifest existed has
  // a full index and no record of it, so everything reads as unbuilt and an
  // update would re-embed the lot. This writes the record from what the index
  // already holds. It only ever adds, so it cannot mask real work.
  const [repairing, setRepairing] = useState(false)
  const [repairMsg, setRepairMsg] = useState('')

  const repairManifest = async () => {
    setRepairing(true); setRepairMsg(''); setErr('')
    try {
      const res = await backfillManifest(server.replace(/\/$/, ''), indexName)
      const data = await readJson(res)
      const left = (data.still_unbuilt || []).length
      setRepairMsg(
        data.added > 0
          ? `Registrerte ${data.added} dokument(er) som allerede lå i dokumentbanken.${left ? ` ${left} er fortsatt ubygget.` : ''}`
          : data.recorded > 0
            ? `Bokføringen stemte allerede — ${data.recorded} dokument(er) var registrert fra før.`
            : 'Fant ingen av dokumentene i den bygde indeksen. De må bygges inn.'
      )
      await onRepaired?.()
    } catch (e) {
      setErr(`Kunne ikke reparere manifestet: ${e.message}`)
    } finally { setRepairing(false) }
  }
  const pollTimer = useRef(null)
  const eventCountRef = useRef(0)  // cumulative events received — used as poll cursor
  const storageKey = `digiung_lab:reindex_job:${indexName}`

  // Resume any in-flight or completed job persisted from a previous mount.
  // Server keeps reindex jobs in memory across panel mounts; we only need
  // to remember the job_id locally per index.
  useEffect(() => {
    if (pollTimer.current) { clearTimeout(pollTimer.current); pollTimer.current = null }
    setJob(null); setBusy(false); setErr(''); setDocFilter('all')
    eventCountRef.current = 0

    let cancelled = false
    let savedJobId = null
    try { savedJobId = localStorage.getItem(storageKey) } catch { savedJobId = null }
    if (!savedJobId) return () => { cancelled = true }

    ;(async () => {
      try {
        const base = server.replace(/\/$/, '')
        const res = await pollReindex(base, savedJobId, 0)
        if (cancelled) return
        if (res.status === 404) {
          try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
          return
        }
        const data = await readJson(res)
        if (cancelled) return
        const initialEvents = data.events || []
        eventCountRef.current = initialEvents.length
        // The server's status is the truth: it turns 'done' only after the new
        // index is reloaded into memory, which comes after ingest's own
        // 'done' event — finishing on that event was too early.
        const effectiveStatus = data.status
        setJob({ status: effectiveStatus, events: initialEvents })
        if (effectiveStatus === 'running') {
          setBusy(true)
          pollTimer.current = setTimeout(() => poll(savedJobId), 700)
        } else {
          try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
        }
      } catch (e) {
        if (!cancelled) setErr(e.message)
      }
    })()

    return () => {
      cancelled = true
      if (pollTimer.current) { clearTimeout(pollTimer.current); pollTimer.current = null }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indexName, server])

  const start = async (mode = 'incremental') => {
    if (mode === 'full' && !window.confirm(
      `Dette sletter eksisterende dokumentbank for «${indexName}» og bygger den om fra bunnen. Fortsette?`
    )) return

    if (pollTimer.current) { clearTimeout(pollTimer.current); pollTimer.current = null }
    eventCountRef.current = 0
    setBusy(true); setErr(''); setAttached(false); setJob({ status: 'running', events: [] })
    try {
      const base = server.replace(/\/$/, '')
      const res = await startReindex(base, indexName, mode)
      let jobId
      try {
        jobId = (await readJson(res)).job_id
      } catch (e) {
        if (e.data?.code !== 'build_running') throw e
        // The bank is busy. Only a real build (another tab or admin) is worth
        // following; the same marker also covers the URL download after the
        // bank was created and a bank delete, and following those would
        // report a build that never ran.
        const kind = e.data.job_kind
        if (kind === 'materialize') {
          throw new Error('Kildene til dokumentbanken lastes fortsatt ned fra nettet. '
            + 'Vent til nedlastingen er ferdig, og prøv å bygge igjen om litt.')
        }
        if (kind === 'delete') throw new Error('Dokumentbanken holder på å bli slettet, og kan ikke bygges.')
        if (kind !== 'build' || !e.data.job_id) throw e
        jobId = e.data.job_id
        setAttached(true)
      }
      setInterrupted(false)
      try { localStorage.setItem(storageKey, jobId) } catch { /* ignore */ }
      poll(jobId)
    } catch (e) { setErr(e.message); setBusy(false); setJob(null) }
  }

  const poll = async (jobId) => {
    try {
      const base = server.replace(/\/$/, '')
      const res = await pollReindex(base, jobId, eventCountRef.current)
      if (res.status === 404) {
        // The server lost the job — almost always an instance restart. The work
        // isn't lost with it: the manifest is only written after each batch is
        // on disk, so a new run picks up exactly where this one stopped.
        try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
        setInterrupted(true)
        setBusy(false)
        return
      }
      const data = await readJson(res)
      const newEvents = data.events || []
      eventCountRef.current += newEvents.length
      // Only the server's status ends the job (see the resume effect above).
      const effectiveStatus = data.status
      setJob(j => ({ status: effectiveStatus, events: [...(j?.events || []), ...newEvents] }))
      if (effectiveStatus === 'running') {
        pollTimer.current = setTimeout(() => poll(jobId), 700)
      } else {
        // Job finished — drop the saved pointer so we don't resume a stale "running" view
        try { localStorage.removeItem(storageKey) } catch { /* ignore */ }
        setBusy(false)
        if (effectiveStatus === 'done') onDone?.()
      }
    } catch (e) { setErr(e.message); setBusy(false) }
  }

  useEffect(() => { onBusyChange?.(busy) }, [busy, onBusyChange])

  // Safety net: keep `busy` in sync with job.status so the button can never
  // get stuck on "Kjører…" if a code path forgets to setBusy(false).
  useEffect(() => {
    if (job && job.status !== 'running' && busy) setBusy(false)
  }, [job, busy])

  const events = useMemo(() => job?.events || [], [job])
  const startEvt = events.find(e => e.event === 'start')
  const latestProgress = [...events].reverse().find(e => typeof e.index === 'number')
  const doneEvt = events.find(e => e.event === 'done')
  const total = startEvt?.total ?? latestProgress?.total ?? 0
  // Count only *completed* documents (terminal per-doc events), not started ones —
  // otherwise the bar jumps to 100% the moment the last/heaviest doc *begins*.
  const completedCount = events.filter(e =>
    e.event === 'doc_done' || e.event === 'doc_failed' ||
    e.event === 'doc_skipped' || e.event === 'skip'
  ).length
  const current = total > 0 ? Math.min(completedCount, total) : completedCount
  const remaining = Math.max(0, total - current)
  // A doc_start without a matching terminal event means that document is still
  // being processed right now.
  const lastStart = [...events].reverse().find(e => e.event === 'doc_start')
  const docInFlight = lastStart && completedCount <= (lastStart.index ?? 0)
  // Finalizing: every document is accounted for but the job hasn't emitted the
  // terminal 'done' yet (server is reloading the index + uploading to blob).
  const finalizing = job?.status === 'running' && total > 0 && current >= total

  // Time left, from how long the documents actually read so far have taken.
  // Entries already in the manifest emit an instant `skip`, so they are left
  // out of both the remaining count and the rate — including them would make
  // the estimate collapse toward zero on a mostly-unchanged dokumentbank.
  const ingestTotal = Math.max(0, total - (startEvt?.already_ingested ?? 0))
  const ingestDone = events.filter(e =>
    e.event === 'doc_done' || e.event === 'doc_failed' || e.event === 'doc_skipped'
  )
  const etaSeconds = (() => {
    if (finalizing || !ingestDone.length || ingestTotal <= ingestDone.length) return null
    const t0 = Date.parse(events.find(e => e.event === 'doc_start')?.ts || '')
    const t1 = Date.parse(ingestDone[ingestDone.length - 1]?.ts || '')
    if (!(t1 > t0)) return null
    const perDoc = (t1 - t0) / ingestDone.length
    return Math.round((perDoc * (ingestTotal - ingestDone.length)) / 1000)
  })()
  // Newest post-processing message to show during the finalizing tail.
  const finalizingMsg = [...events].reverse().find(e =>
    ['reload', 'blob_upload', 'synced', 'cleared'].includes(e.event) && e.message
  )?.message
  // Hold the bar just under full during finalizing so 100% means "truly done".
  // Nothing for an incremental run to do — a full rebuild is still allowed.
  const nothingToDo = toIngest === 0 && toPrune === 0

  const pct = total > 0
    ? (finalizing ? 99 : Math.round((current / total) * 100))
    : 0
  const docEvents = events.filter(e =>
    e.event === 'doc_done' || e.event === 'doc_failed' ||
    e.event === 'doc_skipped' || e.event === 'skip'
  ).slice().reverse()

  // Per-document outcome list, used for the summary table once a run completes.
  const docResults = useMemo(() => {
    const out = []
    for (const ev of events) {
      let status = null
      if (ev.event === 'doc_done')        status = 'new'
      else if (ev.event === 'doc_failed') status = 'failed'
      else if (ev.event === 'doc_skipped' || ev.event === 'skip') status = 'skipped'
      if (!status) continue
      out.push({
        status,
        tittel:  ev.tittel  || '',
        kilde:   ev.url || ev.kilde || ev.filnavn || '',
        message: ev.message || '',
      })
    }
    return out
  }, [events])

  const docCounts = {
    all:     docResults.length,
    new:     docResults.filter(d => d.status === 'new').length,
    skipped: docResults.filter(d => d.status === 'skipped').length,
    failed:  docResults.filter(d => d.status === 'failed').length,
  }
  const filteredDocs = docFilter === 'all' ? docResults : docResults.filter(d => d.status === docFilter)

  // ETA: average duration of *real* work (doc_done / doc_failed), ignoring near-instant skips
  const realWork = events.filter(e => e.event === 'doc_done' || e.event === 'doc_failed')
  let etaMs = null
  if (realWork.length >= 1 && startEvt?.ts && remaining > 0) {
    const startMs = new Date(startEvt.ts).getTime()
    const lastMs  = new Date(realWork[realWork.length - 1].ts).getTime()
    const remainingReal = events.filter(e => e.event === 'doc_start' || e.event === 'doc_done' || e.event === 'doc_failed').length
      ? Math.max(0, remaining)  // upper bound — assumes remaining docs need real work
      : remaining
    const avgMs = (lastMs - startMs) / realWork.length
    etaMs = avgMs * remainingReal
  }

  const fmtDur = (ms) => {
    if (ms == null) return '—'
    const s = Math.max(1, Math.round(ms / 1000))
    if (s < 60) return `~${s} sek`
    const m = Math.floor(s / 60)
    const rs = s % 60
    if (m < 60) return rs > 0 ? `~${m} min ${rs} sek` : `~${m} min`
    const h = Math.floor(m / 60)
    return `~${h} t ${m % 60} min`
  }

  return (
    <div style={{ ...card, padding: '1rem 1.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.6, maxWidth: 460 }}>
          {nothingToDo ? (
            <span>Ingen endringer — dokumentbanken er i takt med listen.</span>
          ) : (
            <>
              <strong style={{ color: C.text, fontWeight: 600 }}>Oppdateringen vil:</strong>{' '}
              {[
                toIngest > 0 && `lese inn ${toIngest} ${toIngest === 1 ? 'dokument' : 'dokumenter'}`,
                toPrune > 0 && `fjerne ${toPrune} ${toPrune === 1 ? 'slettet dokument' : 'slettede dokumenter'}`,
              ].filter(Boolean).join(' og ')}.
            </>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={() => start('incremental')} disabled={busy || nothingToDo}
            title={nothingToDo ? 'Ingenting å oppdatere' : 'Les inn nye og endrede dokumenter'}
            style={{ ...btn.primary, ...(busy || nothingToDo ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
            {busy ? <>Kjører<LoadingDots /></> : 'Oppdater dokumentbanken'}
          </button>
          <button onClick={() => start('full')} disabled={busy} style={btn.ghost}>
            Bygg dokumentbanken på nytt
          </button>
          <button
            onClick={repairManifest}
            disabled={busy || repairing || !indexName}
            title="Registrer dokumenter som allerede ligger i dokumentbanken, men som mangler i bokføringen"
            style={{ ...btn.ghost, ...(busy || repairing || !indexName ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
            {repairing ? <>Reparerer<LoadingDots /></> : 'Reparer manifest'}
          </button>
          <InfoButton title={REINDEX_INFO.title} paragraphs={REINDEX_INFO.paragraphs} align="right" />
        </div>
      </div>

      {repairMsg && (
        <div style={{
          marginTop: 12, padding: '9px 12px', borderRadius: 8,
          background: C.successBg, border: `1px solid ${C.border}`,
          fontSize: 12.5, color: C.textMute, lineHeight: 1.6,
        }}>
          {repairMsg}
        </div>
      )}

      {attached && job?.status === 'running' && (
        <div style={{ fontSize: 12, color: C.textMute, marginTop: 10 }}>
          En bygging av denne dokumentbanken kjørte allerede. Viser fremdriften for den.
        </div>
      )}
      {err && <div style={{ fontSize: 12, color: C.danger, marginTop: 10 }}>{err}</div>}

      {interrupted && (
        <div style={{
          marginTop: 12, padding: '10px 12px', borderRadius: 8,
          background: C.warnBg, border: `1px solid ${C.border}`,
          fontSize: 12.5, color: C.textMute, lineHeight: 1.6,
        }}>
          <strong style={{ color: C.text }}>Byggingen ble avbrutt</strong> — serveren startet
          sannsynligvis på nytt. {current > 0 ? `${current} av ${total} dokumenter rakk å bli bygget inn, og de er lagret.` : 'Det som rakk å bli bygget inn er lagret.'}{' '}
          Kjør «Oppdater dokumentbanken» på nytt, så fortsetter den der den slapp.
        </div>
      )}

      {job && (
        <div style={{ marginTop: 14 }}>
          {job.status === 'running' && !startEvt && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, marginBottom: 12 }}>
              <LoadingDots />
              <span style={{ fontSize: 14, color: C.textMute }}>Initialiserer reindeksering — laster dokumentlisten…</span>
            </div>
          )}

          {job.status === 'running' && startEvt && (
            <div style={{ padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 28, fontWeight: 700, color: C.text, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
                  {current}<span style={{ color: C.textFaint, fontWeight: 500 }}> / {total}</span>
                </div>
                <div style={{ fontSize: 13, color: C.textMute }}>dokumenter fullført</div>
                {etaSeconds != null && (
                  <div style={{ fontSize: 13, color: C.textFaint }}>· {formatEta(etaSeconds)} igjen</div>
                )}
                <div style={{ marginLeft: 'auto', fontSize: 18, fontWeight: 700, color: C.accent, fontVariantNumeric: 'tabular-nums' }}>
                  {pct}%
                </div>
              </div>

              <div style={{ height: 12, background: C.border, borderRadius: 99, overflow: 'hidden', marginBottom: 12 }}>
                <div
                  className={finalizing ? 'reindex-bar-indeterminate' : undefined}
                  style={{
                    height: '100%',
                    width: `${pct}%`,
                    background: `linear-gradient(90deg, ${C.accent}, #60A5FA)`,
                    borderRadius: 99,
                    transition: 'width .4s ease-out',
                    minWidth: pct > 0 ? 8 : 0,
                  }}
                />
              </div>

              {finalizing ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: C.textMute }}>
                  <LoadingDots />
                  <span>Fullfører — lagrer og laster opp dokumentbank{finalizingMsg ? ` (${finalizingMsg})` : '…'}</span>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 13, marginBottom: docInFlight && lastStart?.tittel ? 8 : 0 }}>
                    <span style={{ color: C.text }}>
                      <strong style={{ color: remaining > 0 ? C.accent : C.success }}>{remaining}</strong> gjenstår
                    </span>
                    {etaMs != null && remaining > 0 && (
                      <span style={{ color: C.textMute }}>{fmtDur(etaMs)} igjen</span>
                    )}
                  </div>

                  {docInFlight && lastStart?.tittel && (
                    <div style={{ fontSize: 12, color: C.textFaint, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <LoadingDots />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        Behandler: {lastStart.tittel}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {job.status === 'done' && doneEvt && (() => {
            // Compute counts from the events we actually received instead of trusting
            // doneEvt.processed/total — the server occasionally double-counts processed
            // items, which would otherwise show e.g. "37/35".
            const newCount     = docCounts.new
            const failedCount  = docCounts.failed
            const skippedCount = docCounts.skipped
            const processed    = newCount + failedCount + skippedCount
            const totalDocs    = startEvt?.total ?? doneEvt.total ?? processed
            return (
              <div style={{ padding: '12px 16px', background: C.successBg, border: `1px solid ${C.success}`, borderRadius: 10, marginBottom: 12, fontSize: 13, color: C.success, fontWeight: 500 }}>
                ✓ Ferdig — {newCount} nye, {failedCount} feilet, {processed}/{totalDocs} totalt prosessert
              </div>
            )
          })()}
          {job.status === 'error' && (() => {
            const errEvt = events.find(e => e.event === 'error')
            return (
              <div style={{ padding: '12px 16px', background: C.dangerBg, border: `1px solid ${C.danger}`, borderRadius: 10, marginBottom: 12, fontSize: 13, color: C.danger, fontWeight: 500 }}>
                <div style={{ marginBottom: errEvt?.message ? 6 : 0 }}>Feil under reindeksering</div>
                {errEvt?.message && (
                  <pre style={{ margin: 0, fontFamily: 'inherit', fontWeight: 400, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {errEvt.message}
                  </pre>
                )}
              </div>
            )
          })()}

          {job.status === 'running' && docEvents.length > 0 && (
            <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, padding: '8px 12px', maxHeight: '50vh', overflowY: 'auto' }}>
              {docEvents.map((ev, i) => (
                <div key={i} style={{ fontSize: 12, color: ev.event === 'doc_failed' ? C.danger : ev.event === 'doc_skipped' ? C.warn : ev.event === 'doc_done' ? C.success : C.textMute, padding: '2px 0' }}>
                  <span style={{ fontFamily: 'monospace', marginRight: 6, color: C.textFaint }}>
                    {ev.event === 'doc_done' && '✓'}
                    {ev.event === 'doc_failed' && '✗'}
                    {ev.event === 'doc_skipped' && '~'}
                    {ev.event === 'skip' && '·'}
                    {ev.event === 'start' && '▶'}
                    {ev.event === 'done' && '■'}
                    {ev.event === 'reload' && '↻'}
                    {ev.event === 'error' && '!'}
                  </span>
                  {ev.tittel || ev.message || ev.event}
                </div>
              ))}
            </div>
          )}

          {(job.status === 'done' || job.status === 'error') && docResults.length > 0 && (
            <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
              <div style={{ display: 'flex', gap: 6, padding: '8px 10px', borderBottom: `1px solid ${C.border}`, background: C.bg, flexWrap: 'wrap' }}>
                {[
                  { key: 'all',     label: 'Alle' },
                  { key: 'new',     label: 'Nye' },
                  { key: 'skipped', label: 'Hoppet over' },
                  { key: 'failed',  label: 'Feilet' },
                ].map(t => {
                  const n = docCounts[t.key]
                  const active = docFilter === t.key
                  return (
                    <button key={t.key} onClick={() => setDocFilter(t.key)} style={{
                      padding: '4px 10px', fontSize: 12, borderRadius: 6,
                      border: `1px solid ${active ? C.accent : C.border}`,
                      background: active ? C.accentBg : C.surface,
                      color: active ? C.accent : C.textMute,
                      cursor: 'pointer', fontFamily: 'inherit', fontWeight: 500,
                    }}>
                      {t.label} <span style={{ color: active ? C.accent : C.textFaint, marginLeft: 2 }}>({n})</span>
                    </button>
                  )
                })}
              </div>

              <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
                {filteredDocs.length === 0 ? (
                  <div style={{ padding: '14px', textAlign: 'center', fontSize: 12, color: C.textFaint }}>Ingen oppføringer i denne kategorien.</div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, tableLayout: 'fixed' }}>
                    <thead>
                      <tr style={{ background: C.bg }}>
                        <th style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: C.textMute, fontWeight: 500, borderBottom: `1px solid ${C.border}`, width: 110, position: 'sticky', top: 0, background: C.bg, zIndex: 1 }}>Status</th>
                        <th style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: C.textMute, fontWeight: 500, borderBottom: `1px solid ${C.border}`, position: 'sticky', top: 0, background: C.bg, zIndex: 1 }}>Tittel / Kilde</th>
                        <th style={{ textAlign: 'left', padding: '6px 10px', fontSize: 12, color: C.textMute, fontWeight: 500, borderBottom: `1px solid ${C.border}`, position: 'sticky', top: 0, background: C.bg, zIndex: 1 }}>Detalj</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDocs.map((d, i) => {
                        const palette = d.status === 'new'
                          ? { bg: C.successBg, fg: C.success, icon: '✓', label: 'Ny' }
                          : d.status === 'failed'
                          ? { bg: C.dangerBg,  fg: C.danger,  icon: '✗', label: 'Feilet' }
                          : { bg: C.warnBg,    fg: C.warn,    icon: '~', label: 'Hoppet' }
                        return (
                          <tr key={i} style={{ borderTop: i === 0 ? 'none' : `1px solid ${C.border}` }}>
                            <td style={{ padding: '6px 10px', verticalAlign: 'top' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 6, background: palette.bg, color: palette.fg, fontWeight: 600, fontSize: 11 }}>
                                <span style={{ fontFamily: 'monospace' }}>{palette.icon}</span> {palette.label}
                              </span>
                            </td>
                            <td style={{ padding: '6px 10px', verticalAlign: 'top' }}>
                              <div style={{ color: C.text, fontWeight: 500, wordBreak: 'break-word' }}>
                                {d.tittel || <span style={{ color: C.textFaint, fontStyle: 'italic' }}>uten tittel</span>}
                              </div>
                              {d.kilde && d.kilde !== d.tittel && (
                                <div style={{ color: C.textFaint, fontSize: 11, wordBreak: 'break-all', marginTop: 2 }}>{d.kilde}</div>
                              )}
                            </td>
                            <td style={{ padding: '6px 10px', verticalAlign: 'top', color: d.status === 'failed' ? C.danger : C.textMute, wordBreak: 'break-word' }}>
                              {d.message || (d.status === 'new' ? 'Lagt til' : d.status === 'skipped' ? 'Allerede indeksert' : '—')}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
