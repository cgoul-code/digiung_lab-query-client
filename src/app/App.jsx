import { useCallback, useEffect, useState } from 'react'
import { AdminDrawer } from '../components/AdminDrawer.jsx'
import { AdminView } from '../features/admin-docs/AdminView.jsx'
import { SkillsAdmin } from '../features/admin-skills/SkillsAdmin.jsx'
import { AnalysisAdmin } from '../features/admin-templates/AnalysisAdmin.jsx'
import { ConversationSidebar } from '../features/history/ConversationSidebar.jsx'
import { EmptyState } from '../features/query/EmptyState.jsx'
import { HealthBanner } from '../features/query/HealthBanner.jsx'
import { PromptsViewer } from '../features/query/PromptsViewer.jsx'
import { QuestionHeader } from '../features/query/QuestionHeader.jsx'
import { QuestionInput } from '../features/query/QuestionInput.jsx'
import { RunModeOptions } from '../features/query/RunModeOptions.jsx'
import { RunSettingsDrawers } from '../features/query/RunSettingsDrawers.jsx'
import { RunToolbar } from '../features/query/RunToolbar.jsx'
import { SkillTiles } from '../features/query/SkillTiles.jsx'
import { TemplateTiles } from '../features/query/TemplateTiles.jsx'
import { ResultsList } from '../features/results/ResultsList.jsx'
import { SettingsModal } from '../features/settings/SettingsModal.jsx'
import { useAdminPanels } from '../hooks/useAdminPanels.js'
import { RESULTS_ID, useAnalysisRunner } from '../hooks/useAnalysisRunner.js'
import { useBankSkills } from '../hooks/useBankSkills.js'
import { useCatalog } from '../hooks/useCatalog.js'
import { useFilters } from '../hooks/useFilters.js'
import { useHealth } from '../hooks/useHealth.js'
import { useHistoryLog } from '../hooks/useHistoryLog.js'
import { useQueryType } from '../hooks/useQueryType.js'
import { useServerUrl } from '../hooks/useServerUrl.js'
import { useSidebarOpen } from '../hooks/useSidebarOpen.js'
import { useTheme } from '../hooks/useTheme.js'
import { QUERY_TYPES } from '../lib/registry.js'
import { lockedWhile } from '../theme/styles.js'
import { C, card } from '../theme/theme.js'
import { BankLabelsContext } from './contexts.js'
import { TopBar } from './TopBar.jsx'


export function App() {
  const [server, setServer] = useServerUrl()
  const [sidebarOpen, setSidebarOpen] = useSidebarOpen()
  const {
    settingsOpen, setSettingsOpen, closeSettings,
    editTemplateKey, editSkillKey, setEditSkillKey,
    analysesOpen, setAnalysesOpen, closeAnalyses, openTemplateEditor,
    skillsOpen, setSkillsOpen, closeSkills, openSkillEditor,
    setAdminPending, setAdminBusy, registerRollback, leaveAdmin,
    view, setView,
  } = useAdminPanels({ setSidebarOpen })
  const [themeName, setThemeName] = useTheme()
  const {
    currentUser, history, activeConvId, setActiveConvId,
    saveConversation, deleteConversation, clearHistory,
  } = useHistoryLog(server)
  const { health, healthRef } = useHealth(server)
  // No answer from the server at all: the health banner says so, and nothing
  // the server would have supplied is shown in the meantime.
  const offline = health.state === 'unreachable'
  const {
    indexes, setIndexes, indexesRef, bankLabels, setBankLabels,
    selectedIndex, setSelectedIndex, selectedIndexRef,
    queryTypeDefs, queryTypesErr, indexesErr, availableQueryTypes,
    refreshExamples, refreshQueryTypes, refreshIndexQueryTypes,
  } = useCatalog(server, !offline)
  const [queryType, setQueryType] = useQueryType(availableQueryTypes)
  const { bankSkills, bankSkillsFor, refreshBankSkills } = useBankSkills(server, selectedIndex, selectedIndexRef)
  const [activeSkill, setActiveSkill] = useState('')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [promptsOpen, setPromptsOpen]   = useState(false)
  const [nPersonas, setNPersonas]       = useState(3)
  const [chunksPerDoc, setChunksPerDoc] = useState(8)
  const [includeAggregate, setIncludeAggregate] = useState(true)
  const [language, setLanguage] = useState('no')
  const {
    filtersOpen, setFiltersOpen, draft, activeFilters, activeFiltersRef, entries, optionsErr,
    refreshFilters, handleDraftChange, applyFilters, clearFilters, removeValue,
    activeCount, cascadingOptions,
  } = useFilters(server, selectedIndex)
  const {
    question, setQuestion, editQuestion, questionError, loading, status, setStatus, statusErr, setStatusErr, statusRef,
    results, setResults, skillChat, setSkillChat, setSkillChatState,
    skillSessionId, setSkillSessionId, newSkillSession, dismissResult,
    cancelRun, runQuery,
  } = useAnalysisRunner({
    server, healthRef, activeSkill, queryType, chunksPerDoc, includeAggregate, language, nPersonas,
    selectedIndexRef, activeFiltersRef, bankSkills, saveConversation, setActiveConvId,
    docCount: entries.length,
  })

  // A skill switched off for this bank — or a bank without it — falls back to
  // the analysemaler. An open samtale with it cannot be continued; say so
  // rather than let the next question quietly start an analysis.
  useEffect(() => {
    if (bankSkillsFor !== selectedIndex) return
    if (activeSkill && !bankSkills.some(s => s.key === activeSkill)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- drops a skill the bank no longer offers, as App always has
      setActiveSkill('')
      if (skillSessionId != null) {
        setSkillSessionId(null)
        setStatusErr(true)
        setStatus(`Skillen «${activeSkill}» er ikke slått på for denne dokumentbanken, så samtalen kan ikke fortsettes. Et nytt spørsmål starter en analyse.`)
      }
    }
  }, [bankSkills, bankSkillsFor, selectedIndex, activeSkill, skillSessionId, setSkillSessionId, setStatus, setStatusErr])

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
  // All stable: state setters and refs from the hooks above.
  }, [
    setView, setResults, setActiveConvId, indexesRef, selectedIndexRef, setSelectedIndex, setQueryType,
    setSkillSessionId, setQuestion, setStatusErr, setStatus, setSkillChatState,
  ])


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
        <AdminDrawer open={view === 'admin'} onClose={leaveAdmin} label="Administrer dokumentbank">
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

        <AdminDrawer open={skillsOpen} onClose={closeSkills} label="Administrer skills">
          <SkillsAdmin
            server={server}
            indexes={indexes}
            currentIndex={selectedIndex}
            onBackToSearch={closeSkills}
            onChanged={refreshBankSkills}
            editKey={editSkillKey}
          />
        </AdminDrawer>

        <AdminDrawer open={analysesOpen} onClose={closeAnalyses} label="Administrer analysemaler">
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

        {indexesErr && !offline && (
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
        {!offline && <div style={{ marginBottom: 16, ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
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
        </div>}

        {/* Search input — large, prominent */}
        <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 14 }}>
          <QuestionHeader loading={loading} language={language} setLanguage={setLanguage} />
          <QuestionInput
            loading={loading}
            question={question}
            setQuestion={editQuestion}
            error={questionError}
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
            optionsErr={offline ? '' : optionsErr}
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
            <div id="run-prompts" style={{ marginTop: 14, padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10 }}>
              <PromptsViewer queryType={queryType} defs={queryTypeDefs} />
            </div>
          )}
        </div>

        {/* Results */}
        {results.length === 0 && !loading && !offline && (
          <EmptyState indexName={selectedIndex} onPick={q => runQuery(q)} />
        )}
        {/* Clears the sticky top bar when a run scrolls here. */}
        <div id={RESULTS_ID} style={{ scrollMarginTop: 72 }}>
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
