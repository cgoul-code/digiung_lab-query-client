import { PlusIcon } from '../../components/icons.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { lockedWhile } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// The question field with Analyser/Spør, «Ny samtale» and «Avbryt», and the
// message when a run was refused for an empty question.
export function QuestionInput({ loading, question, setQuestion, error, runQuery, placeholder, health, openSkillSession, activeSkill, newSkillSession, cancelRun }) {
  return (
    <>
    <div style={{ display: 'flex', gap: 10 }}>
      <div style={{ flex: 1, position: 'relative', display: 'flex', ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
        <input
          id="analysis-question"
          value={question}
          onChange={e => setQuestion(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !loading && runQuery()}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'analysis-question-error' : undefined}
          style={{
            flex: 1, padding: '12px 16px', borderRadius: 10,
            border: `1px solid ${error ? C.danger : C.borderHi}`, background: C.surface,
            fontSize: 15, outline: 'none', fontFamily: 'inherit', color: C.text,
            transition: 'border-color .15s ease-out, box-shadow .15s ease-out',
          }}
          onFocus={e => {
            e.target.style.borderColor = C.accent
            e.target.style.boxShadow = `0 0 0 3px ${C.accentSoft}`
          }}
          onBlur={e => {
            e.target.style.borderColor = error ? C.danger : C.borderHi
            e.target.style.boxShadow = 'none'
          }}
        />
      </div>
      <button onClick={() => runQuery()} disabled={loading || health.state !== 'ready'} style={{
        padding: '12px 24px', borderRadius: 10, border: 'none',
        background: loading || health.state !== 'ready' ? C.borderHi : C.accent,
        color: C.onAccent, cursor: loading || health.state !== 'ready' ? 'not-allowed' : 'pointer',
        fontSize: 15, fontWeight: 500, whiteSpace: 'nowrap', fontFamily: 'inherit',
        minWidth: 110,
      }}>
        {loading ? <LoadingDots /> : openSkillSession ? 'Spør videre' : activeSkill ? 'Spør' : 'Analyser'}
      </button>
      {openSkillSession && !loading && (
        <button onClick={newSkillSession} title="Avslutt samtalen og begynn på nytt — den ligger fortsatt i samtaleloggen" style={{
          padding: '12px 16px', borderRadius: 10,
          border: `1px solid ${C.borderHi}`, background: C.surface, color: C.text,
          cursor: 'pointer', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', fontFamily: 'inherit',
        }}>
          <PlusIcon size={14} /> Ny samtale
        </button>
      )}
      {loading && (
        <button onClick={cancelRun} style={{
          padding: '12px 18px', borderRadius: 10,
          border: `1px solid ${C.danger}`, background: C.surface, color: C.danger,
          cursor: 'pointer', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
          fontFamily: 'inherit',
        }}>
          Avbryt
        </button>
      )}
    </div>
    {error && (
      <div id="analysis-question-error" role="alert" style={{ fontSize: 13, color: C.danger, marginTop: 6 }}>
        {error}
      </div>
    )}
    </>
  )
}
