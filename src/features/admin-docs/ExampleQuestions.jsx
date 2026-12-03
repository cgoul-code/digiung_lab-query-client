import { useEffect, useState } from 'react'
import { saveExampleQuestions } from '../../api/adminDocs.js'
import { fetchExampleQuestions } from '../../api/catalog.js'
import { ApiError, readJson } from '../../api/client.js'
import { TrashIcon } from '../../components/icons.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { EXAMPLE_QUESTIONS, MAX_EXAMPLE_QUESTIONS } from '../../content/examples.js'
import { btn, inp } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// The suggestions offered on an empty analysis screen for one bank. Saved on
// their own, apart from the document list — they never need a rebuild.
export function ExampleQuestions({ server, indexName, onChanged }) {
  const [saved, setSaved] = useState(null)      // null while loading
  const [draft, setDraft] = useState([])
  const [loadErr, setLoadErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const base = server.replace(/\/$/, '')

  useEffect(() => {
    let cancelled = false
    fetchExampleQuestions(base)
      .then(readJson)
      .then(map => {
        if (cancelled) return
        const qs = Array.isArray(map?.[indexName]) ? map[indexName] : []
        setSaved(qs); setDraft(qs)
      })
      .catch(e => {
        if (cancelled) return
        setSaved([]); setDraft([])
        setLoadErr(e?.status === 404
          ? 'Serveren har ikke støtte for eksempelspørsmål ennå — den må deployes før endringer kan lagres.'
          : 'Kunne ikke hente de lagrede spørsmålene.')
      })
    return () => { cancelled = true }
  }, [base, indexName])

  const builtIn = EXAMPLE_QUESTIONS[indexName] || EXAMPLE_QUESTIONS._default
  const clean = draft.map(q => q.trim()).filter(Boolean)
  // Blank rows don't count: they are dropped on save anyway.
  const dirty = saved != null && JSON.stringify(clean) !== JSON.stringify(saved)
  const touched = saved != null && JSON.stringify(draft) !== JSON.stringify(saved)
  const full = draft.length >= MAX_EXAMPLE_QUESTIONS

  const edit = (fn) => { setDraft(fn); setMsg(''); setErr('') }

  const save = async () => {
    setBusy(true); setErr(''); setMsg('')
    try {
      const res = await saveExampleQuestions(base, indexName, clean)
      const data = await readJson(res).catch(e => {
        if (e.status === 404 && !e.data) throw new ApiError('Serveren har ikke støtte for eksempelspørsmål ennå.', 404)
        throw e
      })
      setSaved(data.questions); setDraft(data.questions); setLoadErr('')
      setMsg(data.using_defaults
        ? 'Lagret. Analysen viser nå standardspørsmålene.'
        : `Lagret — ${data.questions.length} spørsmål.`)
      await onChanged?.()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  if (saved == null) {
    return <div style={{ fontSize: 12.5, color: C.textFaint }}>Henter spørsmålene<LoadingDots /></div>
  }

  const disabledLook = { opacity: 0.5, cursor: 'not-allowed' }

  return (
    <div style={{ maxWidth: 720 }}>
      {loadErr && <div style={{ fontSize: 12, color: C.textMute, marginBottom: 10 }}>{loadErr}</div>}

      {draft.length === 0 ? (
        <div style={{ fontSize: 12.5, color: C.textMute, marginBottom: 4 }}>
          <div style={{ marginBottom: 6 }}>Banken har ingen egne spørsmål. Analysen viser disse standardspørsmålene:</div>
          <ul style={{ margin: '0 0 10px', paddingLeft: 18, color: C.textFaint, lineHeight: 1.6 }}>
            {builtIn.map((q, i) => <li key={i}>{q}</li>)}
          </ul>
        </div>
      ) : draft.map((q, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
          <input
            value={q}
            onChange={e => edit(d => d.map((v, j) => (j === i ? e.target.value : v)))}
            placeholder="Skriv et spørsmål…"
            maxLength={300}
            aria-label={`Eksempelspørsmål ${i + 1}`}
            style={{ ...inp.text, flex: 1 }}
          />
          <button
            onClick={() => edit(d => d.filter((_, j) => j !== i))}
            disabled={busy}
            title="Fjern spørsmålet"
            aria-label={`Fjern spørsmål ${i + 1}`}
            style={{ ...btn.danger, display: 'inline-flex', alignItems: 'center' }}><TrashIcon /></button>
        </div>
      ))}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
        {draft.length === 0 && (
          <button onClick={() => edit(() => [...builtIn])} disabled={busy} style={{ ...btn.ghost }}
            title="Kopier standardspørsmålene inn som utgangspunkt">
            Rediger disse
          </button>
        )}
        <button
          onClick={() => edit(d => [...d, ''])}
          disabled={busy || full}
          title={full ? `Maks ${MAX_EXAMPLE_QUESTIONS} spørsmål` : 'Legg til et spørsmål'}
          style={{ ...btn.ghost, ...(busy || full ? disabledLook : {}) }}>
          + Legg til spørsmål
        </button>
        <button onClick={save} disabled={busy || !dirty}
          style={{ ...btn.primary, ...(busy || !dirty ? disabledLook : {}) }}>
          {busy ? 'Lagrer…' : 'Lagre spørsmålene'}
        </button>
        <button onClick={() => edit(() => saved)} disabled={busy || !touched}
          style={{ ...btn.ghost, ...(busy || !touched ? disabledLook : {}) }}>
          Forkast endringer
        </button>
        {dirty && !busy && <span style={{ fontSize: 12, color: C.warn }}>Ikke lagret</span>}
        {msg && <span style={{ fontSize: 12, color: C.success }}>{msg}</span>}
      </div>
      {err && <div style={{ fontSize: 12, color: C.danger, marginTop: 8 }}>{err}</div>}
    </div>
  )
}
