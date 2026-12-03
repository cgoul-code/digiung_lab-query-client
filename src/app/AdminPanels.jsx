import { AdminDrawer } from '../components/AdminDrawer.jsx'
import { AdminView } from '../features/admin-docs/AdminView.jsx'
import { SkillsAdmin } from '../features/admin-skills/SkillsAdmin.jsx'
import { AnalysisAdmin } from '../features/admin-templates/AnalysisAdmin.jsx'

// The three admin panels opened from Innstillinger, each in its own modal
// drawer, wired to the catalogue state App keeps.
export function AdminPanels({
  server, indexes, setIndexes, selectedIndex, selectedIndexRef, setSelectedIndex, setQueryType,
  setBankLabels, setResults, view, leaveAdmin, setAdminPending, setAdminBusy, registerRollback,
  refreshExamples, refreshFilters, refreshIndexQueryTypes, refreshQueryTypes,
  skillsOpen, closeSkills, setSkillsDirty, editSkillKey, refreshBankSkills,
  analysesOpen, closeAnalyses, setAnalysesDirty, editTemplateKey,
}) {
  return (
    <>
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
          // A fresh index always defaults to "Fri dybdeanalyse" — the only type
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
        onDirtyChange={setSkillsDirty}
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
        onDirtyChange={setAnalysesDirty}
        onChanged={async () => { await refreshQueryTypes(); await refreshIndexQueryTypes() }}
      />
    </AdminDrawer>
    </>
  )
}
