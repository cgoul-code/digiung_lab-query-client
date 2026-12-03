import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  cancelAggregate, POLL_RETRY_DELAYS, pollAggregate, PollFailed, querySkill, startAggregate,
} from './api/aggregate.js'
import {
  fetchBankLabels, fetchBankSkills, fetchExampleQuestions, fetchFilterOptions, fetchHealth,
  fetchIndexes, fetchIndexQueryTypes, fetchQueryTypes,
} from './api/catalog.js'
import { ApiError, readJson } from './api/client.js'
import { webserverEndPoint } from './api/config.js'
import { fetchAuthMe, fetchHistory, fetchMe, saveHistory } from './api/history.js'
import { BankLabelsContext } from './app/contexts.js'
import { TopBar } from './app/TopBar.jsx'
import { AdminDrawer } from './components/AdminDrawer.jsx'
import { Modal } from './components/Modal.jsx'
import { AdminView } from './features/admin-docs/AdminView.jsx'
import { SkillsAdmin } from './features/admin-skills/SkillsAdmin.jsx'
import { AnalysisAdmin } from './features/admin-templates/AnalysisAdmin.jsx'
import { ConversationSidebar } from './features/history/ConversationSidebar.jsx'
import { EmptyState } from './features/query/EmptyState.jsx'
import { HealthBanner } from './features/query/HealthBanner.jsx'
import { PromptsViewer } from './features/query/PromptsViewer.jsx'
import { QuestionHeader } from './features/query/QuestionHeader.jsx'
import { QuestionInput } from './features/query/QuestionInput.jsx'
import { RunModeOptions } from './features/query/RunModeOptions.jsx'
import { RunSettingsDrawers } from './features/query/RunSettingsDrawers.jsx'
import { RunToolbar } from './features/query/RunToolbar.jsx'
import { SkillTiles } from './features/query/SkillTiles.jsx'
import { TemplateTiles } from './features/query/TemplateTiles.jsx'
import { ResultsList } from './features/results/ResultsList.jsx'
import { loadHistory, persistHistory } from './lib/history.js'
import {
  outputKeyFor, QUERY_TYPES, queryTypesForIndex, registerExampleQuestions, registerQueryTypes,
} from './lib/registry.js'
import {
  INDEX_STORAGE_KEY, QUERYTYPE_STORAGE_KEY, SERVER_STORAGE_KEY, SIDEBAR_STORAGE_KEY,
  THEME_STORAGE_KEY,
} from './lib/storage.js'
import { isHttpUrl } from './lib/url.js'
import { btn, lockedWhile } from './theme/styles.js'
import { applyTheme, C, card, metaLabel } from './theme/theme.js'
import { DEFAULT_THEME, THEME_LIST, THEMES } from './theme/themes.js'

function SettingsMenuRow({ title, description, onClick }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left',
      padding: '12px 14px', borderRadius: 10, cursor: 'pointer',
      border: `1px solid ${C.border}`, background: C.surface, fontFamily: 'inherit',
    }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: C.text }}>{title}</span>
        <span style={{ display: 'block', fontSize: 12, color: C.textMute, lineHeight: 1.5, marginTop: 2 }}>
          {description}
        </span>
      </span>
      <span aria-hidden="true" style={{ fontSize: 16, color: C.textFaint }}>›</span>
    </button>
  )
}

// Every server change reruns the whole bootstrap, so the field keeps a draft
// and only hands over a complete http(s) URL once typing has paused (audit M4).
const SERVER_URL_DEBOUNCE_MS = 600
function ServerUrlField({ server, onServerChange }) {
  const [draft, setDraft] = useState(server)
  const valid = isHttpUrl(draft.trim())
  useEffect(() => {
    const value = draft.trim()
    if (value === server || !isHttpUrl(value)) return
    const t = setTimeout(() => onServerChange(value), SERVER_URL_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [draft, server, onServerChange])
  // Closing the settings before the pause is over still applies a valid URL.
  const latest = useRef({ draft, server, onServerChange })
  useEffect(() => { latest.current = { draft, server, onServerChange } })
  useEffect(() => () => {
    const { draft: d, server: cur, onServerChange: apply } = latest.current
    const value = d.trim()
    if (value !== cur && isHttpUrl(value)) apply(value)
  }, [])
  return (
    <>
      <input value={draft} onChange={e => setDraft(e.target.value)}
        aria-label="Server-URL" aria-invalid={!valid || undefined}
        style={{ width: '100%', padding: '8px 12px', border: `1px solid ${valid ? C.border : C.danger}`, borderRadius: 8, fontSize: 13, boxSizing: 'border-box', fontFamily: 'monospace', background: C.surface, color: C.text }} />
      <div style={{ fontSize: 12, marginTop: 6, color: valid ? C.textFaint : C.danger }}>
        {valid
          ? 'Tas i bruk når du slutter å skrive, og huskes i denne nettleseren.'
          : 'Skriv en full adresse som begynner med http:// eller https://, med et fullt vertsnavn (f.eks. server.example.no) eller localhost.'}
      </div>
      <button type="button"
        onClick={() => { setDraft(webserverEndPoint); onServerChange(webserverEndPoint) }}
        disabled={server === webserverEndPoint && draft.trim() === webserverEndPoint}
        style={{ ...btn.ghost, marginTop: 10 }}>
        Tilbakestill til standard
      </button>
    </>
  )
}

// Settings sit in a modal overlay on top of the app: dismissed with the close
// button, a click on the backdrop, or Escape. The page behind it can't scroll
// while it is open.
// Everything administrative, behind one ⚙: the two settings open in place, the
// two panels take over the screen and close this on the way out.
function SettingsModal({ open, onClose, server, onServerChange, themeName, onThemeChange, onOpenDocs, onOpenTemplates, onOpenSkills }) {
  const [pane, setPane] = useState('')   // '' is the menu itself

  // Each open starts at the menu — a pane left over from last time is not where
  // anyone expects to land. Adjusted during render, like Modal's own size.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) setPane('')
  }

  const back = (
    <button onClick={() => setPane('')} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 16,
      padding: '6px 12px', borderRadius: 8, cursor: 'pointer',
      border: `1px solid ${C.border}`, background: C.surface, color: C.textMute,
      fontSize: 12.5, fontFamily: 'inherit',
    }}>‹ Innstillinger</button>
  )

  return (
    <Modal open={open} onClose={onClose}
      title={pane === 'server' ? 'Server-URL' : pane === 'tema' ? 'Fargetema' : 'Innstillinger'}>
      {pane === '' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <SettingsMenuRow
            title="Server-URL"
            description="Hvilken server klienten henter dokumentbanker og analyser fra."
            onClick={() => setPane('server')} />
          <SettingsMenuRow
            title="Fargetema"
            description="Utseendet i appen."
            onClick={() => setPane('tema')} />
          <SettingsMenuRow
            title="Administrer dokumentbank"
            description="Legg til og rediger dokumenter, bygg banken, og sett eksempelspørsmålene."
            onClick={onOpenDocs} />
          <SettingsMenuRow
            title="Administrer analysemaler"
            description="Lag og rediger maler, og velg hvilke den enkelte banken tilbyr."
            onClick={onOpenTemplates} />
          <SettingsMenuRow
            title="Administrer skills"
            description="Prompter som svarer raskt ut fra ett søk i hele banken. Last opp som .md-filer, og slå dem på per bank."
            onClick={onOpenSkills} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <button onClick={onClose} style={{
              padding: '8px 18px', borderRadius: 8, border: `1px solid ${C.border}`,
              background: C.surface, color: C.text, cursor: 'pointer',
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
            }}>Lukk</button>
          </div>
        </div>
      )}

      {pane === 'server' && (
        <>
          {back}
          <div style={{ ...metaLabel, marginBottom: 8 }}>Server-URL</div>
        <ServerUrlField server={server} onServerChange={onServerChange} />

        </>
      )}

      {pane === 'tema' && (
        <>
        {back}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {THEME_LIST.map(t => {
            const selected = t.key === themeName
            return (
              <button key={t.key} onClick={() => onThemeChange(t.key)}
                title={t.label}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '6px 10px', borderRadius: 8, cursor: 'pointer',
                  border: `1px solid ${selected ? C.accent : C.border}`,
                  background: selected ? C.accentBg : C.surface,
                  color: selected ? C.accent : C.text,
                  fontSize: 13, fontWeight: 500, fontFamily: 'inherit',
                }}>
                <span style={{
                  width: 16, height: 16, borderRadius: 999,
                  background: t.swatch, border: `1.5px solid ${C.border}`,
                  display: 'inline-block',
                }} />
                {t.label}
              </button>
            )
          })}
        </div>

        </>
      )}
    </Modal>
  )
}

export default function App() {
  const [server, setServer]             = useState(() => {
    try {
      const saved = window.localStorage.getItem(SERVER_STORAGE_KEY)
      if (saved && isHttpUrl(saved)) return saved
    } catch { /* private window */ }
    return webserverEndPoint
  })
  // Remembered only while it differs from the build's default, so a later
  // deploy with a new default is not overridden by a stale copy.
  useEffect(() => {
    try {
      if (server === webserverEndPoint) window.localStorage.removeItem(SERVER_STORAGE_KEY)
      else window.localStorage.setItem(SERVER_STORAGE_KEY, server)
    } catch { /* private window */ }
  }, [server])
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Set by the pencil on a template card: which template the analysemaler panel
  // should open for editing. Cleared when the panel closes, or reopening it
  // from Innstillinger would jump straight back into that editor.
  const [editTemplateKey, setEditTemplateKey] = useState('')
  const [editSkillKey, setEditSkillKey] = useState('')
  const closeSettings = useCallback(() => setSettingsOpen(false), [])

  const closeAnalyses = useCallback(() => {
    setAnalysesOpen(false)
    setEditTemplateKey('')
  }, [])

  // The pencil on a template card: straight into that template's editor.
  const openTemplateEditor = useCallback((key) => {
    setSettingsOpen(false)
    setSidebarOpen(false)
    setSkillsOpen(false); setEditSkillKey('')
    setEditTemplateKey(key)
    setAnalysesOpen(true)
  }, [])

  // The pencil on a skill tile: straight into that skill's editor.
  const closeSkills = useCallback(() => {
    setSkillsOpen(false)
    setEditSkillKey('')
  }, [])
  const openSkillEditor = useCallback((key) => {
    setSettingsOpen(false)
    setSidebarOpen(false)
    closeAnalyses()
    setEditSkillKey(key)
    setSkillsOpen(true)
  }, [closeAnalyses])

  // Set while the document list holds changes step 2 hasn't built in yet. Lives
  // here rather than in AdminView so it survives switching to search and back.
  const [adminPending, setAdminPending] = useState(false)
  // A build or import is running in the panel. Leaving would discard the list
  // changes the job is in the middle of committing.
  const [adminBusy, setAdminBusy] = useState(false)
  // The analyses panel. Kept separate from `view` so the documents panel's own
  // guards and rollback stay untouched; they overlay the same area, so opening
  // one closes the other.
  const [analysesOpen, setAnalysesOpen] = useState(false)
  const [skillsOpen, setSkillsOpen]     = useState(false)
  // AdminView hands us its undo function so the confirm below can discard the
  // session's changes before the panel goes away.
  const adminRollbackRef = useRef(null)
  const registerRollback = useCallback((fn) => { adminRollbackRef.current = fn }, [])
  // Resolves true once the panel is closed. A second call while the first is
  // still rolling back is ignored (review B #4): it would run the rollback
  // twice and report the second run's 404/409s as failures.
  const leavingAdminRef = useRef(false)
  const leaveAdmin = useCallback(async () => {
    if (adminBusy || leavingAdminRef.current) return false
    if (adminPending) {
      if (!window.confirm(
        'Dokumentlisten er endret uten at dokumentbanken er oppdatert.\n\n'
        + 'Lukker du nå, forkastes endringene og listen settes tilbake slik den var '
        + 'da du åpnet panelet. Vil du beholde dem, kjør steg 2 «Bygg dokumentbanken» først.\n\n'
        + 'Lukke og forkaste endringene?'
      )) return false
      leavingAdminRef.current = true
      let outcome
      try { outcome = await adminRollbackRef.current?.() }
      catch (e) { outcome = { ok: false, message: `Endringene kunne ikke angres: ${e.message}` } }
      finally { leavingAdminRef.current = false }
      if (outcome && !outcome.ok) {
        // Stay in the panel: the list is not what the user was promised.
        window.alert(outcome.message)
        return false
      }
      if (outcome?.notice) window.alert(outcome.notice)
      setAdminPending(false)
    }
    setView('search')
    return true
  }, [adminPending, adminBusy])
  const [themeName, setThemeName]       = useState(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (saved && THEMES[saved]) return saved
    } catch { /* ignore */ }
    return DEFAULT_THEME
  })

  // Apply synchronously during render so children see the fresh palette on
  // the same render that themeName changes. useEffect would run too late.
  applyTheme(themeName)

  useEffect(() => {
    try { window.localStorage.setItem(THEME_STORAGE_KEY, themeName) } catch { /* ignore */ }
  }, [themeName])
  const [view, setView]                 = useState('search')   // 'search' | 'admin'
  // Conversation log (left panel). Identity comes from App Service Easy Auth via
  // /me; when present the log is mirrored server-side (/history) so it follows the
  // user across devices. Without identity it stays per-browser in localStorage.
  const [currentUser, setCurrentUser]   = useState(null)
  const userRef                         = useRef(null)
  userRef.current = currentUser
  const serverSyncRef                   = useRef(false)  // true only when the API sees our identity
  const [history, setHistory]           = useState(() => loadHistory(null))
  const [activeConvId, setActiveConvId] = useState(null)
  const [sidebarOpen, setSidebarOpen]   = useState(() => {
    try { return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== '0' } catch { return true }
  })
  useEffect(() => {
    try { window.localStorage.setItem(SIDEBAR_STORAGE_KEY, sidebarOpen ? '1' : '0') } catch { /* ignore */ }
  }, [sidebarOpen])

  // Resolve identity, then load that user's log (server first, local cache fallback).
  // Two possible identity sources:
  //   1. API /me  — works when the App Service receives the principal (same origin
  //      or a Static Web Apps linked backend). Enables cross-device server sync.
  //   2. Static Web Apps /.auth/me — same origin as this SPA; gives the signed-in
  //      user even when the API can't see it, but only for per-browser namespacing.
  useEffect(() => {
    const base = server.replace(/\/$/, '')
    let cancelled = false
    ;(async () => {
      let user = null
      let serverBacked = false
      try {
        const r = await fetchMe(base)
        if (r.ok) { const u = (await readJson(r)).user; if (u) { user = u; serverBacked = true } }
      } catch { /* auth off or unreachable */ }
      if (!user) {
        try {
          const r = await fetchAuthMe()
          if (r.ok) { const cp = (await readJson(r)).clientPrincipal; if (cp?.userDetails) user = cp.userDetails }
        } catch { /* no SWA auth */ }
      }
      if (cancelled) return
      userRef.current = user
      serverSyncRef.current = serverBacked
      setCurrentUser(user)
      let list = loadHistory(user)
      if (serverBacked) {
        try {
          const r = await fetchHistory(base)
          if (r.ok) {
            const srv = (await readJson(r)).history
            if (Array.isArray(srv)) { list = srv; persistHistory(srv, user) }
          }
        } catch { /* keep local cache */ }
      }
      if (!cancelled) setHistory(list)
    })()
    return () => { cancelled = true }
  }, [server])

  // Mirror the full log to the server (fire-and-forget) — only when the API can
  // actually attribute it to this user; otherwise it stays per-browser.
  const syncServer = useCallback((list) => {
    if (!serverSyncRef.current) return
    const base = server.replace(/\/$/, '')
    saveHistory(base, list).catch(() => {})
  }, [server])

  const saveConversation = useCallback((entry) => {
    setHistory(prev => {
      const next = persistHistory([entry, ...prev.filter(c => c.id !== entry.id)], userRef.current)
      syncServer(next)
      return next
    })
    setActiveConvId(entry.id)
  }, [syncServer])
  const deleteConversation = useCallback((id) => {
    setHistory(prev => {
      const next = persistHistory(prev.filter(c => c.id !== id), userRef.current)
      syncServer(next)
      return next
    })
    setActiveConvId(cur => (cur === id ? null : cur))
  }, [syncServer])
  const clearHistory = useCallback(() => {
    if (!window.confirm('Slette hele samtaleloggen?')) return
    setHistory(() => { const next = persistHistory([], userRef.current); syncServer(next); return next })
    setActiveConvId(null)
  }, [syncServer])
  const openConversation = useCallback((entry) => {
    setView('search')
    setResults(entry.result ? [entry.result] : [])
    setActiveConvId(entry.id)
    // The entry belongs to its bank: continuing it (or re-running the question)
    // on whatever bank happens to be selected would answer from other documents.
    const entryIndex = entry.index || entry.result?.index_name || ''
    // Only a loaded bank list can say a bank is gone: before /indexes has
    // answered (or when it failed) the list is empty, not authoritative.
    const banksKnown = indexesRef.current.length > 0
    const bankGone = banksKnown && !!entryIndex && !indexesRef.current.includes(entryIndex)
    if (entryIndex && !bankGone && entryIndex !== selectedIndexRef.current) {
      selectedIndexRef.current = entryIndex
      setSelectedIndex(entryIndex)
    }
    if (entry.queryType) setQueryType(entry.queryType)
    setActiveSkill(entry.skill || '')
    if (bankGone && entry.result?._type === 'skill_session') {
      // Nowhere to continue it: show it read-only and say why.
      setSkillSessionId(null)
      setActiveSkill('')
      setQuestion('')
      setStatusErr(true)
      setStatus(`Dokumentbanken «${entryIndex}» finnes ikke lenger, så samtalen kan bare leses.`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    // A samtale picks up where it was left: the next question continues it.
    if (entry.result?._type === 'skill_session') {
      setSkillSessionId(entry.result._id)
      setSkillChatState(true)
      try { localStorage.setItem('skillChat', '1') } catch { /* private window */ }
      setQuestion('')
    } else {
      setQuestion(entry.question || '')
    }
    if (bankGone) {
      // The question is restored, but a new run would use the selected bank.
      setStatusErr(true)
      setStatus(`Dokumentbanken «${entryIndex}» finnes ikke lenger. Kjører du spørsmålet på nytt, brukes den valgte dokumentbanken.`)
    } else {
      setStatus('')
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  const [question, setQuestion]         = useState('')
  const [loading, setLoading]           = useState(false)
  const [status, setStatus]             = useState('')
  const [statusErr, setStatusErr]       = useState(false)
  // Server index-load readiness (polled from /health). Querying is blocked
  // until every index has finished loading — no silent fallback to another one.
  const [health, setHealth]             = useState({ state: 'loading', message: 'Kobler til serveren…', loaded: [], expected: [], failed: {} })
  const healthRef                       = useRef(health)
  healthRef.current = health
  const cancelRef                       = useRef({ controller: null, jobId: null, cancelled: false })
  const [results, setResults]           = useState([])
  const resultsRef                      = useRef(results)
  resultsRef.current = results
  // Samtalemodus for skills: follow-up questions continue the open samtale.
  // The choice is remembered per browser; the samtale itself is the
  // skill_session result whose _id is skillSessionId.
  const [skillChat, setSkillChatState]  = useState(() => {
    try { return localStorage.getItem('skillChat') === '1' } catch { return false }
  })
  const setSkillChat = useCallback((on) => {
    setSkillChatState(on)
    try { localStorage.setItem('skillChat', on ? '1' : '0') } catch { /* private window */ }
  }, [])
  const [skillSessionId, setSkillSessionId] = useState(null)
  // Ends the open samtale: it leaves the screen but stays in the samtalelogg.
  const newSkillSession = useCallback(() => {
    setResults(prev => prev.filter(r => r._type !== 'skill_session'))
    setSkillSessionId(null)
    setQuestion('')
    setActiveConvId(null)
    setStatusErr(false)
    setStatus('Ny samtale — skriv det første spørsmålet.')
    document.getElementById('analysis-question')?.focus()
  }, [])
  // Clears one result off the screen. The run itself stays in the samtalelogg.
  const dismissResult = useCallback((i) => {
    setResults(prev => prev.filter((_, j) => j !== i))
  }, [])
  const [indexes, setIndexes]           = useState([])
  const indexesRef                      = useRef(indexes)
  indexesRef.current = indexes
  const [bankLabels, setBankLabels]     = useState({})
  // { indexName: [keys] }, or null while /admin/index-query-types is out. The
  // two are not interchangeable: {} says "no bank pins anything", which offers
  // every mal, so an unanswered call must not be able to look like one.
  const [indexQueryTypes, setIndexQueryTypes] = useState(null)
  const [selectedIndex, setSelectedIndex] = useState('')
  const selectedIndexRef                = useRef('')
  const [options, setOptions]           = useState({})
  const [entries, setEntries]           = useState([])
  const [optionsErr, setOptionsErr]     = useState('')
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
  const [filtersOpen, setFiltersOpen]   = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [promptsOpen, setPromptsOpen]   = useState(false)
  const [queryType, setQueryType]       = useState('free')
  // Frozen snapshot of the last-used report type, read once at mount. We can't
  // init queryType from it directly: until the bank and the malkatalog are both
  // known, that report type may not be "available" yet and the reset effect
  // below would wipe it. It is restored once availableQueryTypes exists.
  const [savedQueryType] = useState(() => {
    try { return window.localStorage.getItem(QUERYTYPE_STORAGE_KEY) || '' } catch { return '' }
  })

  // Only the analysetyper the selected dokumentbank offers - null while we
  // still lack the pieces to say. Both calls must be in: queryTypesForIndex
  // filters the QUERY_TYPES catalogue by the bank's pinned keys, so running it
  // on a half-loaded catalogue drops every mal the bank pinned that
  // /query-types hasn't delivered yet, leaving 'Fri analyse' standing alone.
  const availableQueryTypes = useMemo(
    () => (indexQueryTypes && queryTypeDefs
      ? queryTypesForIndex(selectedIndex, indexQueryTypes)
      : null),
    // queryTypeDefs isn't read here, but registerQueryTypes refills the module
    // array QUERY_TYPES when it lands, and that has to recompute this.
    [selectedIndex, indexQueryTypes, queryTypeDefs]
  )

  // The skills the selected bank offers, and the one picked instead of an
  // analysemal ('' when an analysemal runs).
  const [bankSkills, setBankSkills] = useState([])
  // Which bank bankSkills belongs to: right after a bank switch it still holds
  // the previous bank's list, which must not decide anything about this one.
  const [bankSkillsFor, setBankSkillsFor] = useState(null)
  const [activeSkill, setActiveSkill] = useState('')
  const refreshBankSkills = useCallback(async () => {
    const index = selectedIndex
    if (!index) { setBankSkills([]); setBankSkillsFor(index); return }
    let list = null
    try {
      const res = await fetchBankSkills(server.replace(/\/$/, ''), index)
      list = await readJson(res)
    } catch { list = null }
    if (selectedIndexRef.current !== index) return   // a newer bank's list is on its way
    setBankSkills(Array.isArray(list) ? list : [])
    // A failed fetch says nothing about which skills the bank offers: leave
    // bankSkillsFor unset so an open samtale is not ended for it.
    setBankSkillsFor(Array.isArray(list) ? index : null)
  }, [server, selectedIndex])
  useEffect(() => { refreshBankSkills() }, [refreshBankSkills])
  // A skill switched off for this bank — or a bank without it — falls back to
  // the analysemaler. An open samtale with it cannot be continued; say so
  // rather than let the next question quietly start an analysis.
  useEffect(() => {
    if (bankSkillsFor !== selectedIndex) return
    if (activeSkill && !bankSkills.some(s => s.key === activeSkill)) {
      setActiveSkill('')
      if (skillSessionId != null) {
        setSkillSessionId(null)
        setStatusErr(true)
        setStatus(`Skillen «${activeSkill}» er ikke slått på for denne dokumentbanken, så samtalen kan ikke fortsettes. Et nytt spørsmål starter en analyse.`)
      }
    }
  }, [bankSkills, bankSkillsFor, selectedIndex, activeSkill, skillSessionId])

  // Restore the last-used analysetype the first time we know what the bank
  // offers, then keep the selection inside that list.
  const queryTypeRestored = useRef(false)
  useEffect(() => {
    if (!availableQueryTypes) return
    const offers = (key) => availableQueryTypes.some(qt => qt.key === key)
    if (!queryTypeRestored.current) {
      queryTypeRestored.current = true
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
  const [nPersonas, setNPersonas]       = useState(3)
  const [chunksPerDoc, setChunksPerDoc] = useState(8)
  const [includeAggregate, setIncludeAggregate] = useState(true)
  const [language, setLanguage] = useState('no')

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
    setDraft({})
    setActiveFilters({})
    setOptions({})

    const controller = new AbortController()
    refreshFilters(controller.signal)
    return () => controller.abort()
  }, [refreshFilters])

  const refreshExamples = useCallback(() => {
    const base = server.replace(/\/$/, '')
    return fetchExampleQuestions(base)
      .then(readJson)
      .then(map => { registerExampleQuestions(map); setExamplesVersion(v => v + 1) })
      .catch(() => {})
  }, [server])

  const refreshQueryTypes = useCallback(() => {
    const base = server.replace(/\/$/, '')
    return fetchQueryTypes(base)
      .then(readJson)
      .then(defs => { registerQueryTypes(defs); setQueryTypeDefs(defs); setCatalogErr('') })
      // Say so rather than carrying on: swallowing this used to leave
      // QUERY_TYPES holding only the innebygde maler for the whole session.
      .catch(() => setCatalogErr('Kunne ikke laste analysemalene fra serveren.'))
  }, [server])

  // Per-index analysetype overrides ({ indexName: [keys] }); needed before we
  // can decide which types a (newly created) index actually exposes.
  const refreshIndexQueryTypes = useCallback(() => {
    const base = server.replace(/\/$/, '')
    return fetchIndexQueryTypes(base)
      .then(readJson)
      .then(map => {
        const m = map && typeof map === 'object' ? map : {}
        setIndexQueryTypes(m); setBankPinsErr('')
        return m
      })
      // Deliberately not {} - that reads as "no bank pins anything" and would
      // offer every mal as though nothing had ever been saved.
      .catch(() => {
        setBankPinsErr('Kunne ikke laste hvilke analysemaler banken tilbyr.')
        return null
      })
  }, [server])

  useEffect(() => {
    const base = server.replace(/\/$/, '')
    // The analysetype is no longer restored here: it needs the malkatalog as
    // well, and these calls land in whatever order the network gives them.
    // The effect above does it once both are in.
    fetchIndexes(base)
      .then(readJson)
      .then(list => {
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
      .catch(e => setIndexesErr(`Kunne ikke laste dokumentbankene fra serveren. ${e.message}`))
    refreshIndexQueryTypes()
    refreshQueryTypes()
    refreshExamples()
    // Without labels every bank shows its key, so a failure here is cosmetic.
    fetchBankLabels(base)
      .then(readJson)
      .then(map => setBankLabels(map && typeof map === 'object' ? map : {}))
      .catch(() => {})
  }, [server, refreshQueryTypes, refreshIndexQueryTypes, refreshExamples])

  // Remember the selected index across sessions (mirrors theme persistence).
  useEffect(() => {
    if (selectedIndex) {
      try { window.localStorage.setItem(INDEX_STORAGE_KEY, selectedIndex) } catch { /* ignore */ }
    }
  }, [selectedIndex])

  // Poll /health until the server reports all indexes loaded. Keeps polling
  // (slower) while not ready so a recovery (e.g. after reindex) is picked up.
  useEffect(() => {
    const base = server.replace(/\/$/, '')
    let cancelled = false
    let timer = null
    const poll = async () => {
      try {
        const r = await fetchHealth(base)
        // A loading server answers 503 with the same JSON body.
        const d = await readJson(r).catch(e => { if (e.data) return e.data; throw e })
        if (cancelled) return
        const ready = !!d.ready
        setHealth({
          state:    ready ? 'ready' : (d.status === 'error' ? 'error' : 'loading'),
          message:  d.message || '',
          loaded:   d.loaded || d.indexes_loaded || [],
          expected: d.expected || [],
          failed:   d.failed || {},
        })
        if (!ready) timer = setTimeout(poll, 2500)
      } catch {
        if (cancelled) return
        // Unreachable almost always means the server is still cold-starting and
        // loading its document banks — an Azure App Service instance spun up after
        // idle can take a couple of minutes. Treat it as "starting up" (not a hard
        // error) and keep polling; it recovers on its own.
        setHealth({
          state: 'connecting',
          message: 'Serveren starter opp og laster dokumentbankene. Etter en periode uten bruk kan oppstart ta opptil et par minutter. Prøver automatisk igjen…',
          loaded: [], expected: [], failed: {},
        })
        timer = setTimeout(poll, 4000)
      }
    }
    setHealth(h => ({ ...h, state: 'loading', message: 'Kobler til serveren…' }))
    poll()
    return () => { cancelled = true; if (timer) clearTimeout(timer) }
  }, [server])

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

  // Starting a run locks the question field (inert), which drops its focus to
  // the page. Move it to the status line, which reports the run's progress.
  // Not to «Avbryt»: the Enter that started the run (or its auto-repeat)
  // would then press it.
  const statusRef = useRef(null)
  useEffect(() => { if (loading) statusRef.current?.focus({ preventScroll: true }) }, [loading])

  const cancelRun = async () => {
    cancelRef.current.cancelled = true
    const { controller, jobId } = cancelRef.current
    if (controller) {
      try { controller.abort() } catch { /* ignore */ }
    }
    if (jobId) {
      try {
        await cancelAggregate(server.replace(/\/$/, ''), jobId)
      } catch { /* ignore */ }
    }
    setStatus('Avbryter…')
  }

  const runQuery = async (overrideQuestion) => {
    const q = (overrideQuestion ?? question).trim()
    // No early return on an empty question: the analysis then runs driven by
    // the query type's system prompt alone.
    // Block until the server has loaded all indexes — avoids querying the wrong
    // (or no) index while loading is still in progress.
    if (healthRef.current.state !== 'ready') {
      setStatusErr(true)
      setStatus(healthRef.current.message || 'Serveren er ikke klar ennå — vent til dokumentbankene er lastet.')
      return
    }
    if (overrideQuestion) setQuestion(overrideQuestion)
    if (activeSkill) return runSkill(q)
    setLoading(true)
    setStatus('Analyserer dokumenter — dette tar 1–3 min…')
    setStatusErr(false)

    const convId = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

    const controller = new AbortController()
    cancelRef.current = { controller, jobId: null, cancelled: false }

    const filters = activeFiltersRef.current
    const filtersToSend = Object.keys(filters).length
      ? Object.fromEntries(Object.entries(filters).map(([k, vals]) => [k, vals.join(';')]))
      : undefined

    try {
      const body = {
        question: q, query_type: queryType,
        chunks_per_doc: chunksPerDoc, index_name: selectedIndexRef.current,
        include_aggregate: includeAggregate,
        language,
        // Only «Personas» has a place to put this, and it is the only template
        // with a slider for it. Sending it everywhere made it look like a
        // setting every analysis has.
        ...(queryType === 'personas' ? { n_personas: nPersonas } : {}),
      }
      if (filtersToSend) body.filters = filtersToSend

      const placeholderId = Date.now()
      setResults(prev => [{
        _type: 'aggregate', _id: placeholderId, _loading: true,
        question: q, query_type: queryType, index_name: selectedIndexRef.current,
        documents_visited: 0, documents_with_findings: 0,
      }, ...prev])

      const res = await startAggregate(server.replace(/\/$/, ''), body, controller.signal)
      const { job_id } = await readJson(res)
      cancelRef.current.jobId = job_id

      const patch = (p) => setResults(prev => prev.map(r => r._id === placeholderId ? { ...r, ...p } : r))
      patch({ _job_id: job_id })

      let last = 0
      let done = false
      let failures = 0
      while (!done) {
        await new Promise(r => setTimeout(r, failures ? POLL_RETRY_DELAYS[failures - 1] : 600))
        if (cancelRef.current.cancelled && failures) throw new DOMException('Avbrutt', 'AbortError')
        let poll
        try {
          const pollRes = await pollAggregate(server.replace(/\/$/, ''), job_id, last)
          // The job store lives in server memory: a 404 means it is gone
          // (restart, or expired) and retrying cannot bring it back.
          if (pollRes.status === 404) {
            throw new PollFailed('Analysejobben finnes ikke lenger på serveren (serveren kan ha startet på nytt). Start analysen på nytt.')
          }
          poll = await readJson(pollRes)
        } catch (e) {
          if (e instanceof PollFailed) throw e
          // A 502/504 from the front end or a dropped connection is often
          // momentary while the job keeps running — retry a few times.
          if (failures >= POLL_RETRY_DELAYS.length) {
            throw new PollFailed(`Nettverksfeil: mistet kontakten med serveren under analysen (${e.message})`)
          }
          failures++
          continue
        }
        failures = 0

        for (const evt of poll.events) {
          if (evt.event === 'node') {
            patch({ _currentNode: evt.node, _nodeMessage: evt.message })
            setStatus(evt.message)
          } else if (evt.event === 'doc_start') {
            patch({ _docIndex: evt.index, _docTotal: evt.total, _docTittel: evt.tittel })
            setStatus(`Behandler «${evt.tittel}»…`)
          } else if (evt.event === 'doc_done') {
            // Extraction runs in parallel, so completions arrive out of order —
            // use the server's monotonic `completed` count for a stable progress
            // number (falling back to index+1 for older servers).
            const visited = evt.completed ?? (evt.index + 1)
            patch({ documents_visited: visited })
            setStatus(`${visited}/${evt.total} dokumenter ferdig`)
          } else if (evt.event === 'result') {
            const items = evt[outputKeyFor(queryType)] || []
            // With the synthesis skipped the item list is empty by design, and
            // reporting "0 resultater" made a successful run look like a failure.
            setStatus(evt.aggregated === false
              ? `${evt.documents_visited} dokumenter · ${evt.documents_with_findings} med funn · analysert per dokument`
              : `${evt.documents_visited} dokumenter · ${evt.documents_with_findings} med funn · ${items.length} resultater`)
            patch({ ...evt, _loading: false, _type: 'aggregate' })
            saveConversation({
              id: convId, ts: Date.now(), mode: 'aggregate', queryType,
              index: selectedIndexRef.current, question: q,
              result: {
                _type: 'aggregate', _id: placeholderId, _loading: false,
                question: q, query_type: queryType, index_name: selectedIndexRef.current, ...evt,
              },
            })
            done = true
          } else if (evt.event === 'cancelled') {
            setStatusErr(true)
            setStatus(`Avbrutt: ${evt.message || 'av bruker'}`)
            patch({ _loading: false, _cancelled: true })
            done = true
          } else if (evt.event === 'error') {
            setStatusErr(true)
            setStatus(`Feil: ${evt.message}`)
            patch({ _loading: false })
            done = true
          }
        }
        last = poll.total
        if (poll.status === 'done' || poll.status === 'error' || poll.status === 'cancelled') done = true
      }
    } catch (e) {
      if (e.name === 'AbortError' || cancelRef.current.cancelled) {
        setStatusErr(true)
        setStatus('Avbrutt av bruker')
        setResults(prev => prev.map(r => r._loading ? { ...r, _loading: false, _cancelled: true } : r))
      } else {
        const message = e instanceof PollFailed || e instanceof ApiError ? e.message : `Nettverksfeil: ${e.message}`
        setStatusErr(true)
        setStatus(message)
        setResults(prev => prev.map(r => r._loading ? { ...r, _loading: false, _error: message } : r))
      }
    } finally {
      cancelRef.current = { controller: null, jobId: null, cancelled: false }
      setLoading(false)
    }
  }

  // One search across the bank and one answer — no job to poll. In samtalemodus
  // the answer joins the open samtale and the earlier turns go along as history;
  // the server keeps no session, so the samtale lives here (and in the logg).
  const runSkill = async (q) => {
    const skill = bankSkills.find(s => s.key === activeSkill)
    if (!q) {
      setStatusErr(true)
      setStatus('Skriv et spørsmål — en skill svarer på spørsmålet ditt.')
      return
    }
    setLoading(true)
    setStatusErr(false)
    const controller = new AbortController()
    cancelRef.current = { controller, jobId: null, cancelled: false }
    const filters = activeFiltersRef.current
    const placeholderId = Date.now()
    const index = selectedIndexRef.current
    const head = {
      _type: 'skill', _id: placeholderId, question: q, index_name: index,
      skill: activeSkill, skill_label: skill?.label || activeSkill,
    }
    // The samtale to continue: only the open one, and only while it is about
    // the same skill and bank — switching either starts a fresh one.
    let session = null
    if (skillChat || skill?.dialog) {
      session = resultsRef.current.find(r => r._type === 'skill_session' && r._id === skillSessionId
        && r.skill === activeSkill && r.index_name === index) || null
      if (!session) {
        session = {
          _type: 'skill_session', _id: placeholderId + 1, convId: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          index_name: index, skill: activeSkill, skill_label: skill?.label || activeSkill, turns: [],
        }
        const fresh = session
        setResults(prev => [fresh, ...prev])
        setSkillSessionId(fresh._id)
      }
    }
    const priorTurns = session ? session.turns.filter(t => !t._loading && !t._error && t.answer) : []
    const convId = session ? session.convId : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    const sessionId = session?._id
    setStatus(priorTurns.length
      ? `Oppfølgingsspørsmål ${priorTurns.length + 1} i samtalen med «${skill?.label || activeSkill}»…`
      : `Søker med «${skill?.label || activeSkill}»…`)
    const patch = sessionId
      ? (p) => setResults(prev => prev.map(r => r._id !== sessionId ? r
          : { ...r, turns: r.turns.map(t => t._id === placeholderId ? { ...t, ...p } : t) }))
      : (p) => setResults(prev => prev.map(r => r._id === placeholderId ? { ...r, ...p } : r))
    if (sessionId) {
      setResults(prev => prev.map(r => r._id === sessionId ? { ...r, turns: [...r.turns, { ...head, _loading: true }] } : r))
    } else {
      setResults(prev => [{ ...head, _loading: true }, ...prev])
    }
    try {
      const body = { skill: activeSkill, question: q, index_name: index, language }
      if (Object.keys(filters).length) {
        body.filters = Object.fromEntries(Object.entries(filters).map(([k, vals]) => [k, vals.join(';')]))
      }
      if (priorTurns.length) body.history = priorTurns.map(t => ({ question: t.question, answer: t.answer }))
      const res = await querySkill(server.replace(/\/$/, ''), body, controller.signal)
      const data = await readJson(res)
      const result = { ...head, ...data, _loading: false }
      patch(result)
      setStatus(`${(data.sources || []).length} tekstbiter fra banken`)
      if (sessionId) {
        setQuestion('')
        const base = session
        saveConversation({
          id: convId, ts: Date.now(), mode: 'skill', skill: activeSkill, index,
          question: priorTurns[0]?.question || q, turns: priorTurns.length + 1,
          result: { ...base, filters: base.filters || data.filters, turns: [...priorTurns, result] },
        })
      } else {
        saveConversation({
          id: convId, ts: Date.now(), mode: 'skill', skill: activeSkill,
          index, question: q, result,
        })
      }
    } catch (e) {
      setStatusErr(true)
      if (e.name === 'AbortError' || cancelRef.current.cancelled) {
        setStatus('Avbrutt av bruker')
        patch({ _loading: false, _cancelled: true, _error: 'Avbrutt.' })
      } else {
        setStatus(`Feil: ${e.message}`)
        patch({ _loading: false, _error: e.message })
      }
    } finally {
      cancelRef.current = { controller: null, jobId: null, cancelled: false }
      setLoading(false)
    }
  }

  // The samtale the next skill question continues, if any — what the input,
  // the button and «Ny samtale» are shown for.
  // A dialogbasert skill is always a samtale, whatever the checkbox says.
  const skillIsDialog = !!bankSkills.find(s => s.key === activeSkill)?.dialog
  const chatOn = skillChat || skillIsDialog
  const openSkillSession = activeSkill && chatOn
    ? results.find(r => r._type === 'skill_session' && r._id === skillSessionId
        && r.skill === activeSkill && r.index_name === selectedIndex && (r.turns || []).length > 0)
    : null
  const placeholder = openSkillSession
    ? (skillIsDialog ? 'Svar eller spør videre — samtalen så langt huskes…' : 'Still et oppfølgingsspørsmål — samtalen så langt huskes…')
    : activeSkill
    ? (bankSkills.find(s => s.key === activeSkill)?.description || 'Skriv et spørsmål…') + ' (skriv spørsmålet ditt)'
    : (QUERY_TYPES.find(q => q.key === queryType)?.description || 'Skriv et spørsmål…')
      + ''

  return (
    <BankLabelsContext.Provider value={bankLabels}>
    <div style={{
      minHeight: '100vh',
      background: C.bg,
      fontFamily: '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      color: C.text,
    }}>
      {/* Top bar */}
      <TopBar
        indexes={indexes}
        loading={loading}
        selectedIndex={selectedIndex}
        selectedIndexRef={selectedIndexRef}
        setSelectedIndex={setSelectedIndex}
        setQueryType={setQueryType}
        bankLabels={bankLabels}
        setSettingsOpen={setSettingsOpen}
        settingsOpen={settingsOpen}
      />

      <div style={{ display: 'flex', alignItems: 'flex-start' }}>
        <ConversationSidebar
          open={sidebarOpen}
          onToggle={() => setSidebarOpen(o => !o)}
          history={history}
          activeId={activeConvId}
          onSelect={openConversation}
          onDelete={deleteConversation}
          onClear={clearHistory}
          user={currentUser}
          locked={loading}
        />
        <AdminDrawer open={view === 'admin'} onClose={leaveAdmin}>
          <AdminView
            server={server}
            indexName={selectedIndex}
            indexes={indexes}
            onSelectIndex={(name) => {
              selectedIndexRef.current = name
              setSelectedIndex(name)
              setQueryType('free')
            }}
            onBackToSearch={leaveAdmin}
            onPendingChange={setAdminPending}
            onBusyChange={setAdminBusy}
            registerRollback={registerRollback}
            onExamplesChanged={refreshExamples}
            onDocsChanged={() => refreshFilters()}
            onIndexCreated={(name) => {
              setIndexes(prev => prev.includes(name) ? prev : [...prev, name].sort())
              selectedIndexRef.current = name
              setSelectedIndex(name)
              // A fresh index always defaults to "Fri analyse" — the only type
              // guaranteed to apply before any per-index types are pinned.
              setQueryType('free')
              // Pick up the analysetyper just pinned to the new index.
              refreshIndexQueryTypes()
            }}
            onBankRenamed={(name, label) => {
              setBankLabels(prev => {
                const next = { ...prev }
                if (label && label !== name) next[name] = label
                else delete next[name]
                return next
              })
            }}
            onIndexDeleted={(name) => {
              setBankLabels(prev => { const next = { ...prev }; delete next[name]; return next })
              const next = indexes.filter(n => n !== name)
              setIndexes(next)
              // Fall back to whatever bank is left, or none at all.
              const fallback = next[0] || ''
              selectedIndexRef.current = fallback
              setSelectedIndex(fallback)
              setQueryType('free')
              setResults([])
              refreshIndexQueryTypes()
            }}
          />
        </AdminDrawer>

        <AdminDrawer open={skillsOpen} onClose={closeSkills}>
          <SkillsAdmin
            server={server}
            indexes={indexes}
            currentIndex={selectedIndex}
            onBackToSearch={closeSkills}
            onChanged={refreshBankSkills}
            editKey={editSkillKey}
          />
        </AdminDrawer>

        <AdminDrawer open={analysesOpen} onClose={closeAnalyses}>
          <AnalysisAdmin
            server={server}
            indexes={indexes}
            currentIndex={selectedIndex}
            editKey={editTemplateKey}
            onBackToSearch={closeAnalyses}
            onChanged={async () => { await refreshQueryTypes(); await refreshIndexQueryTypes() }}
          />
        </AdminDrawer>
        <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ maxWidth: 1440, margin: '0 auto', padding: '32px 32px 64px' }}>

        {indexesErr && (
          <div role="alert" style={{
            ...card, padding: '0.9rem 1.25rem', marginBottom: 16,
            border: `1px solid ${C.danger}`, background: C.dangerBg, color: C.danger, fontSize: 13.5,
          }}>
            {indexesErr} Last siden på nytt, eller kontroller Server-URL under Innstillinger.
          </div>
        )}

        {/* Index-load readiness banner — querying is blocked until ready */}
        <HealthBanner health={health} />
        {/* Analysetype */}
        <div style={{ marginBottom: 16, ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
          <TemplateTiles
            availableQueryTypes={availableQueryTypes}
            queryTypesErr={queryTypesErr}
            activeSkill={activeSkill}
            queryType={queryType}
            queryTypeDefs={queryTypeDefs}
            loading={loading}
            setQueryType={setQueryType}
            setActiveSkill={setActiveSkill}
            openTemplateEditor={openTemplateEditor}
          />
          <SkillTiles
            bankSkills={bankSkills}
            activeSkill={activeSkill}
            loading={loading}
            setActiveSkill={setActiveSkill}
            openSkillEditor={openSkillEditor}
          />
          <RunModeOptions
            activeSkill={activeSkill}
            skillIsDialog={skillIsDialog}
            loading={loading}
            chatOn={chatOn}
            setSkillChat={setSkillChat}
            includeAggregate={includeAggregate}
            setIncludeAggregate={setIncludeAggregate}
          />
        </div>

        {/* Search input — large, prominent */}
        <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 14 }}>
          <QuestionHeader loading={loading} language={language} setLanguage={setLanguage} />
          <QuestionInput
            loading={loading}
            question={question}
            setQuestion={setQuestion}
            runQuery={runQuery}
            placeholder={placeholder}
            health={health}
            openSkillSession={openSkillSession}
            activeSkill={activeSkill}
            newSkillSession={newSkillSession}
            cancelRun={cancelRun}
          />

          {/* Options row: filters + advanced */}
          <RunToolbar
            loading={loading}
            filtersOpen={filtersOpen}
            setFiltersOpen={setFiltersOpen}
            activeCount={activeCount}
            advancedOpen={advancedOpen}
            setAdvancedOpen={setAdvancedOpen}
            promptsOpen={promptsOpen}
            setPromptsOpen={setPromptsOpen}
            status={status}
            statusRef={statusRef}
            statusErr={statusErr}
          />

          {/* Filters and analysis depth apply to the next run, so they are
              locked while one is active. */}
          <RunSettingsDrawers
            loading={loading}
            optionsErr={optionsErr}
            filtersOpen={filtersOpen}
            draft={draft}
            handleDraftChange={handleDraftChange}
            applyFilters={applyFilters}
            clearFilters={clearFilters}
            cascadingOptions={cascadingOptions}
            entries={entries}
            activeFilters={activeFilters}
            removeValue={removeValue}
            advancedOpen={advancedOpen}
            queryType={queryType}
            nPersonas={nPersonas}
            setNPersonas={setNPersonas}
            chunksPerDoc={chunksPerDoc}
            setChunksPerDoc={setChunksPerDoc}
          />

          {/* Instructions drawer — sits below, as its own thing */}
          {promptsOpen && (
            <div style={{ marginTop: 14, padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10 }}>
              <PromptsViewer queryType={queryType} defs={queryTypeDefs} />
            </div>
          )}
        </div>

        {/* Results */}
        {results.length === 0 && !loading && (
          <EmptyState indexName={selectedIndex} onPick={q => runQuery(q)} />
        )}
        <ResultsList
          server={server}
          results={results}
          chatOn={chatOn}
          skillSessionId={skillSessionId}
          newSkillSession={newSkillSession}
          dismissResult={dismissResult}
          setSkillSessionId={setSkillSessionId}
        />

      </div>
        </div>

      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={closeSettings}
        server={server}
        onServerChange={setServer}
        themeName={themeName}
        onThemeChange={setThemeName}
        onOpenDocs={() => {
          setSettingsOpen(false); setSidebarOpen(false); setAnalysesOpen(false); setSkillsOpen(false); setEditSkillKey(''); setView('admin')
        }}
        onOpenTemplates={async () => {
          setSettingsOpen(false); setSidebarOpen(false)
          // The documents panel may refuse to close (a build running, the
          // rollback declined or failed); then stay there.
          if (!(await leaveAdmin())) return
          setSkillsOpen(false); setEditSkillKey(''); setAnalysesOpen(true)
        }}
        onOpenSkills={async () => {
          setSettingsOpen(false); setSidebarOpen(false)
          if (!(await leaveAdmin())) return
          closeAnalyses(); setSkillsOpen(true)
        }}
      />
    </div>
    </BankLabelsContext.Provider>
  )
}
