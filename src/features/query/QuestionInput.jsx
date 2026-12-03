import { useEffect, useRef, useState } from 'react'
import { LightbulbIcon, PlusIcon } from '../../components/icons.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { lockedWhile, tapTarget } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'
import { ExamplesDialog } from './ExamplesDialog.jsx'

// The question field with Analyser/Spør, «Ny samtale» and «Avbryt», and the
// message when a run was refused for an empty question. On a phone the field
// takes the whole row and the buttons share the row below. «Eksempler» opens
// the bank's example questions; picking one fills the field without running.
export function QuestionInput({ loading, question, setQuestion, error, runQuery, placeholder, health, openSkillSession, activeSkill, newSkillSession, cancelRun, examples = [], indexName }) {
  const narrow = useNarrow()
  const action = narrow ? { flex: 1, ...tapTarget(true) } : null
  const inputRef = useRef(null)
  const [examplesOpen, setExamplesOpen] = useState(false)
  // Set when a question was picked: once the dialog has closed (and handed
  // focus back to its opener) the field takes focus, caret at the end.
  const focusFieldOnClose = useRef(false)
  useEffect(() => {
    if (examplesOpen || !focusFieldOnClose.current) return
    focusFieldOnClose.current = false
    const el = inputRef.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [examplesOpen])
  const pickExample = (q) => {
    setQuestion(q)
    focusFieldOnClose.current = true
    setExamplesOpen(false)
  }
  const examplesOff = loading ? 'Ikke tilgjengelig mens en kjøring pågår'
    : examples.length === 0 ? 'Denne dokumentbanken har ingen eksempelspørsmål' : ''
  return (
    <>
    <div style={{ display: 'flex', gap: narrow ? 8 : 10, flexWrap: narrow ? 'wrap' : undefined }}>
      <div style={{ flex: narrow ? '1 1 100%' : 1, position: 'relative', display: 'flex', minWidth: 0, ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
        <input
          id="analysis-question"
          ref={inputRef}
          value={question}
          onChange={e => setQuestion(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !loading && runQuery()}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'analysis-question-error' : undefined}
          // Always drawn as if focused, so the field stands out as the place to
          // start. An empty-question error switches it to the danger colours.
          style={{
            flex: 1, minWidth: 0, padding: '12px 16px', borderRadius: 10,
            border: `1px solid ${error ? C.danger : C.accent}`,
            boxShadow: `0 0 0 3px ${error ? C.dangerBg : C.accentSoft}`,
            background: C.surface,
            fontSize: 15, outline: 'none', fontFamily: 'inherit', color: C.text,
            transition: 'border-color .15s ease-out, box-shadow .15s ease-out',
          }}
        />
      </div>
      <button onClick={() => runQuery()} disabled={loading || health.state !== 'ready'} style={{
        padding: '12px 24px', borderRadius: 10, border: 'none',
        background: loading || health.state !== 'ready' ? C.borderHi : C.accent,
        color: C.onAccent, cursor: loading || health.state !== 'ready' ? 'not-allowed' : 'pointer',
        fontSize: 15, fontWeight: 500, whiteSpace: 'nowrap', fontFamily: 'inherit',
        minWidth: 110, ...action,
      }}>
        {loading ? <LoadingDots /> : openSkillSession ? 'Spør videre' : activeSkill ? 'Spør' : 'Analyser'}
      </button>
      <button type="button" onClick={() => setExamplesOpen(true)} disabled={!!examplesOff}
        title={examplesOff || 'Velg et eksempelspørsmål for denne dokumentbanken'}
        aria-haspopup="dialog" aria-describedby={examplesOff ? 'examples-off-reason' : undefined} style={{
          padding: '12px 16px', borderRadius: 10,
          border: `1px solid ${C.borderHi}`, background: C.surface,
          color: examplesOff ? C.textFaint : C.text, cursor: examplesOff ? 'not-allowed' : 'pointer',
          fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', fontFamily: 'inherit',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, ...action,
        }}>
        <LightbulbIcon size={15} /> Eksempler
      </button>
      {examplesOff && <span id="examples-off-reason" hidden>{examplesOff}</span>}
      {openSkillSession && !loading && (
        <button onClick={newSkillSession} title="Avslutt samtalen og begynn på nytt — den ligger fortsatt i samtaleloggen" style={{
          padding: '12px 16px', borderRadius: 10,
          border: `1px solid ${C.borderHi}`, background: C.surface, color: C.text,
          cursor: 'pointer', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap', fontFamily: 'inherit',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, ...action,
        }}>
          <PlusIcon size={14} /> Ny samtale
        </button>
      )}
      {loading && (
        <button onClick={cancelRun} style={{
          padding: '12px 18px', borderRadius: 10,
          border: `1px solid ${C.danger}`, background: C.surface, color: C.danger,
          cursor: 'pointer', fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap',
          fontFamily: 'inherit', ...action,
        }}>
          Avbryt
        </button>
      )}
    </div>
    <ExamplesDialog open={examplesOpen} onClose={() => setExamplesOpen(false)}
      examples={examples} indexName={indexName} onPick={pickExample} />
    {error && (
      <div id="analysis-question-error" role="alert" style={{ fontSize: 13, color: C.danger, marginTop: 6 }}>
        {error}
      </div>
    )}
    </>
  )
}
