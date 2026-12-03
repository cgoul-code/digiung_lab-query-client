import { useCallback, useRef, useState } from 'react'

const DISCARD_FORM = 'Du har endringer som ikke er lagret.\n\nLukke panelet og forkaste endringene?'

// Innstillinger and the three admin panels: which is open, which template or
// skill to open straight into, and leaving the documents panel (which may
// first have to undo the session's list changes).
export function useAdminPanels({ setSidebarOpen }) {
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

  // The skills and analysemaler panels tell us when a form in them holds
  // changes that aren't saved. Escape, the backdrop and «×» then ask first,
  // as the documents panel does, rather than drop a half-written skill or a
  // half-done veiviser without a word.
  const skillsDirtyRef = useRef(false)
  const analysesDirtyRef = useRef(false)
  const setSkillsDirty = useCallback((d) => { skillsDirtyRef.current = d }, [])
  const setAnalysesDirty = useCallback((d) => { analysesDirtyRef.current = d }, [])
  const requestCloseSkills = useCallback(() => {
    if (skillsDirtyRef.current && !window.confirm(DISCARD_FORM)) return
    skillsDirtyRef.current = false
    setSkillsOpen(false)
    setEditSkillKey('')
  }, [])
  const requestCloseAnalyses = useCallback(() => {
    if (analysesDirtyRef.current && !window.confirm(DISCARD_FORM)) return
    analysesDirtyRef.current = false
    closeAnalyses()
  }, [closeAnalyses])

  // The pencil on a template card: straight into that template's editor.
  const openTemplateEditor = useCallback((key) => {
    setSettingsOpen(false)
    setSidebarOpen(false)
    setSkillsOpen(false); setEditSkillKey('')
    setEditTemplateKey(key)
    setAnalysesOpen(true)
  }, [setSidebarOpen])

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
  }, [closeAnalyses, setSidebarOpen])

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
  const [view, setView]                 = useState('search')   // 'search' | 'admin'

  return {
    settingsOpen, setSettingsOpen, closeSettings,
    editTemplateKey, editSkillKey, setEditSkillKey,
    analysesOpen, setAnalysesOpen, closeAnalyses, openTemplateEditor,
    skillsOpen, setSkillsOpen, closeSkills, openSkillEditor,
    requestCloseSkills, requestCloseAnalyses, setSkillsDirty, setAnalysesDirty,
    setAdminPending, setAdminBusy, registerRollback, leaveAdmin,
    view, setView,
  }
}
