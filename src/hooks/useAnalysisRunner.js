import { useCallback, useEffect, useRef, useState } from 'react'
import {
  cancelAggregate, POLL_RETRY_DELAYS, pollAggregate, PollFailed, querySkill, startAggregate,
} from '../api/aggregate.js'
import { ApiError, readJson } from '../api/client.js'
import { runEstimate } from '../lib/format.js'
import { scrollBehavior } from '../lib/motion.js'
import { needsQuestion, outputKeyFor, QUERY_TYPES } from '../lib/registry.js'

// The element App renders the result cards in.
export const RESULTS_ID = 'analysis-results'

// Running an analysis or a skill question: the question, the run's status,
// the result cards, the skill samtale, and cancelling.
export function useAnalysisRunner({
  server, healthRef, activeSkill, skillTopK, queryType, chunksPerDoc, includeAggregate, language, nPersonas,
  selectedIndexRef, activeFiltersRef, bankSkills, saveConversation, setActiveConvId, docCount,
}) {
  const [question, setQuestion]         = useState('')
  const [loading, setLoading]           = useState(false)
  const [status, setStatus]             = useState('')
  const [statusErr, setStatusErr]       = useState(false)
  // Shown under the field when a run is refused for want of a question; gone
  // as soon as the user types.
  const [questionError, setQuestionError] = useState('')
  const editQuestion = useCallback((value) => {
    setQuestion(value)
    setQuestionError('')
  }, [])
  const refuseEmpty = (message) => {
    setQuestionError(message)
    setStatus('')
    document.getElementById('analysis-question')?.focus()
  }
  const cancelRef                       = useRef({ controller: null, jobId: null, cancelled: false })
  const [results, setResults]           = useState([])
  const resultsRef                      = useRef(results)
  resultsRef.current = results
  // Samtalemodus for skills: follow-up questions continue the open samtale.
  // On by default — a follow-up that silently forgot the question before
  // surprised first-time users. Turning it off is remembered per browser; the
  // samtale itself is the skill_session result whose _id is skillSessionId.
  const [skillChat, setSkillChatState]  = useState(() => {
    try { return localStorage.getItem('skillChat') !== '0' } catch { return true }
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
  }, [setActiveConvId])
  // Clears one result off the screen. The run itself stays in the samtalelogg.
  const dismissResult = useCallback((i) => {
    setResults(prev => prev.filter((_, j) => j !== i))
  }, [])

  // Starting a run locks the question field (inert), which drops its focus to
  // the page. Move it to the status line, which reports the run's progress.
  // Not to «Avbryt»: the Enter that started the run (or its auto-repeat)
  // would then press it.
  // The new card lands under the tiles and the question, often below the
  // fold, so the result area is scrolled to the top of the view as well.
  const statusRef = useRef(null)
  useEffect(() => {
    if (!loading) return
    statusRef.current?.focus({ preventScroll: true })
    document.getElementById(RESULTS_ID)?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
  }, [loading])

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
    // An empty question is refused where nothing else drives the run; other
    // templates then run on their standard question.
    // Block until the server has loaded all indexes — avoids querying the wrong
    // (or no) index while loading is still in progress.
    if (healthRef.current.state !== 'ready') {
      setStatusErr(true)
      setStatus(healthRef.current.message || 'Serveren er ikke klar ennå — vent til dokumentbankene er lastet.')
      return
    }
    if (overrideQuestion) setQuestion(overrideQuestion)
    setQuestionError('')
    if (activeSkill) return runSkill(q)
    if (!q && needsQuestion(queryType)) {
      const label = QUERY_TYPES.find(t => t.key === queryType)?.label || 'Analysen'
      refuseEmpty(`Skriv et spørsmål først — «${label}» trenger et spørsmål å analysere dokumentene ut fra.`)
      return
    }
    setLoading(true)
    setStatus(`Analyserer dokumenter — ${runEstimate(docCount)}…`)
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
      // The job lives on this server only: a logg entry reopened after a
      // Server-URL change must not ask another one for it.
      patch({ _job_id: job_id, _server: server.replace(/\/$/, '') })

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
            // The job id goes into the logg too: reopened within the hour the
            // server still has the job, and the report can be downloaded.
            const finishedAt = Date.now()
            patch({ ...evt, _loading: false, _type: 'aggregate', _finished_at: finishedAt })
            saveConversation({
              id: convId, ts: finishedAt, mode: 'aggregate', queryType,
              index: selectedIndexRef.current, question: q,
              result: {
                _type: 'aggregate', _id: placeholderId, _loading: false, _job_id: job_id, _server: server.replace(/\/$/, ''), _finished_at: finishedAt,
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
      refuseEmpty('Skriv et spørsmål — en skill svarer på spørsmålet ditt.')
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
      // The number of passages from «Analysedybde», on every turn of a samtale.
      const body = { skill: activeSkill, question: q, index_name: index, language, top_k: skillTopK }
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

  return {
    question, setQuestion, editQuestion, questionError, loading, status, setStatus, statusErr, setStatusErr, statusRef,
    results, setResults, skillChat, setSkillChat, setSkillChatState,
    skillSessionId, setSkillSessionId, newSkillSession, dismissResult,
    cancelRun, runQuery,
  }
}
