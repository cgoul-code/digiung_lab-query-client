import { ServerContext } from '../../app/contexts.js'
import { AggregateResultCard } from './aggregate/AggregateResultCard.jsx'
import { QueryResultCard } from './QueryResultCard.jsx'
import { SkillResultCard } from './skill/SkillResultCard.jsx'
import { SkillSessionCard } from './skill/SkillSessionCard.jsx'

// The result cards, newest first. Document links in them resolve against the
// server the app talks to.
export function ResultsList({ server, results, chatOn, skillSessionId, newSkillSession, dismissResult, setSkillSessionId }) {
  return (
    <ServerContext.Provider value={server}>
      {/* Keyed by id: new results are prepended, and an index key would hand
          the old first card's UI state to the new one. Old log entries
          without an id fall back to their position. */}
      {results.map((data, i) =>
        data._type === 'aggregate'
          ? <AggregateResultCard key={data._id ?? `i${i}`} data={data} onDismiss={() => dismissResult(i)} />
          : data._type === 'skill'
            ? <SkillResultCard key={data._id ?? `i${i}`} data={data} onDismiss={() => dismissResult(i)} />
          : data._type === 'skill_session'
            ? <SkillSessionCard key={data._id} data={data}
                active={chatOn && data._id === skillSessionId}
                onNewSession={chatOn && data._id === skillSessionId ? newSkillSession : null}
                onDismiss={() => { dismissResult(i); if (data._id === skillSessionId) setSkillSessionId(null) }} />
            : <QueryResultCard key={data._id ?? `i${i}`} data={data} onDismiss={() => dismissResult(i)} />
      )}
    </ServerContext.Provider>
  )
}
