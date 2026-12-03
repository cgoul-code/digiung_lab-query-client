import { useCallback, useEffect, useRef, useState } from 'react'
import {
  deleteQueryType, fetchAdminQueryTypes, saveBankQueryTypes, saveQueryType, setQueryTypeBuiltin,
  suggestQueryType,
} from '../../api/adminTemplates.js'
import { fetchIndexQueryTypes } from '../../api/catalog.js'
import { readJson } from '../../api/client.js'
import { useBankName } from '../../app/contexts.js'
import { AutoTextarea } from '../../components/AutoTextarea.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { builtinQueryType } from '../../lib/registry.js'
import { btn, inp } from '../../theme/styles.js'
import { C, card, metaLabel } from '../../theme/theme.js'
import { InstructionsEditorModal } from './InstructionsEditorModal.jsx'
import { InstructionsViewerModal } from './InstructionsViewerModal.jsx'
import { TemplateList } from './TemplateList.jsx'
import { TemplateWizard } from './TemplateWizard.jsx'

// Create and edit analysetyper. Built-in types can have their instructions
// changed and reset; types made here can also be renamed and deleted.
//
// Two ways to make one: the veiviser, which builds a structured template that
// answers in fields it declares, and the simple form, which produces the generic
// {label, description, sources} finding shape from two instructions.
export function AnalysisAdmin({ server, indexes, currentIndex, onBackToSearch, onChanged, editKey }) {
  const bankName = useBankName()
  const [types, setTypes]   = useState(null)
  const [err, setErr]       = useState('')
  const [busy, setBusy]     = useState(false)
  const [editing, setEditing] = useState(null)   // key being edited
  const [draft, setDraft]   = useState({})
  const [creating, setCreating] = useState(false)
  // null when closed; otherwise {meta, wizard} — the answers the veiviser opens on.
  const [wizard, setWizard] = useState(null)
  const [form, setForm]     = useState({
    key: '', label: '', description: '', copy_from: '',
    extract_system: '', aggregate_system: '', default_question: '',
  })
  const [suggesting, setSuggesting] = useState(false)

  // Copying supplies the instructions; starting blank means writing them, and
  // the description is the one thing the author has already put into words.
  const suggest = async () => {
    setSuggesting(true); setErr('')
    try {
      const res = await suggestQueryType(base, form.label, form.description)
      const data = await readJson(res)
      setForm(f => ({
        ...f,
        extract_system: data.extract_system || f.extract_system,
        aggregate_system: data.aggregate_system || f.aggregate_system,
        default_question: data.default_question || f.default_question,
      }))
    } catch (e) { setErr(e.message) } finally { setSuggesting(false) }
  }

  // Which templates each bank offers. An absent entry means the bank follows
  // each template's own default rule rather than an explicit list.
  const [bankMap, setBankMap] = useState(null)
  const [bank, setBank]       = useState('')
  const [bankPick, setBankPick] = useState(null)   // null until a bank is chosen
  const [bankMsg, setBankMsg] = useState('')

  const base = server.replace(/\/$/, '')

  const load = useCallback(async () => {
    setErr('')
    try {
      const res = await fetchAdminQueryTypes(base)
      const data = await readJson(res)
      setTypes((data.query_types || []).map(r => ({
        ...r,
        label: r.label || builtinQueryType(r.key)?.label || '',
        description: r.description || builtinQueryType(r.key)?.description || '',
        editable: r.editable ?? (!!r.custom && !r.builtin),
      })))
    } catch (e) { setErr(e.message); setTypes([]) }
  }, [base])

  useEffect(() => { load() }, [load])

  // What a bank offers today - either its pinned list, or, with no list, every
  // mal. "Every mal" has to be the catalogue this panel loaded: the module
  // array QUERY_TYPES holds only the innebygde maler until /query-types lands,
  // and saving off that would quietly unpin every egen mal the bank had.
  const pickFor = (name, map, catalogue) => {
    const pinned = map?.[name]
    return new Set(Array.isArray(pinned) ? pinned : (catalogue || []).map(r => r.key))
  }

  const loadBankMap = useCallback(async () => {
    try {
      const res = await fetchIndexQueryTypes(base)
      const map = res.ok ? (await readJson(res)) : {}
      setBankMap(map)
    } catch { setBankMap({}) }
  }, [base])

  useEffect(() => { loadBankMap() }, [loadBankMap])

  // The bank being edited is the one selected at the top of the screen — follow
  // it rather than making the user pick a bank again here.
  useEffect(() => {
    if (bankMap == null || types == null) return
    setBank(currentIndex || '')
    setBankPick(currentIndex ? pickFor(currentIndex, bankMap, types) : null)
    setBankMsg('')
  }, [currentIndex, bankMap, types])

  const selectBank = (name) => {
    setBank(name)
    setBankMsg('')
    setBankPick(name && types ? pickFor(name, bankMap, types) : null)
  }

  const saveBank = async () => {
    if (!bank || !bankPick) return
    setBusy(true); setErr(''); setBankMsg('')
    try {
      const res = await saveBankQueryTypes(base, bank, [...(bankPick || [])])
      const data = await readJson(res)
      setBankMsg(data.using_defaults
        ? 'Lagret. Banken bruker nå standardreglene for hver mal.'
        : `Lagret. Banken tilbyr ${data.query_types.length} ${data.query_types.length === 1 ? 'mal' : 'maler'}.`)
      await loadBankMap()
      await onChanged?.()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const after = async () => { await load(); await loadBankMap(); await onChanged?.() }

  const create = async () => {
    setBusy(true); setErr('')
    try {
      const res = await saveQueryType(base, null, form)
      await readJson(res)
      setCreating(false)
      setForm({
        key: '', label: '', description: '', copy_from: '',
        extract_system: '', aggregate_system: '', default_question: '',
      })
      await after()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const save = async () => {
    setBusy(true); setErr('')
    try {
      const res = await saveQueryType(base, editing, draft)
      await readJson(res)
      setEditing(null)
      await after()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // Moving a template into the standard set locks it; moving it back is what
  // makes it editable again, so neither direction is a one-way door.
  const setBuiltin = async (row, builtin) => {
    setBusy(true); setErr('')
    try {
      const res = await setQueryTypeBuiltin(base, row.key, builtin)
      await readJson(res)
      await after()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const remove = async (row) => {
    const what = row.editable
      ? `Slette analysemalen «${row.label || row.key}»?\n\nDette kan ikke angres.`
      : `Tilbakestille «${row.label || row.key}» til instruksjonene som følger med?`
    if (!window.confirm(what)) return
    setBusy(true); setErr('')
    try {
      const res = await deleteQueryType(base, row.key)
      await readJson(res)
      await after()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  // A template the veiviser built is reopened there, in the terms it was written
  // in. Everything else opens in the instruction editor.
  const startEdit = (row) => {
    if (row.wizard) {
      setCreating(false)
      setErr('')
      setWizard({
        meta: {
          key: row.key, label: row.label, description: row.description,
          default_question: row.default_question,
        },
        wizard: row.wizard,
      })
      return
    }
    setEditing(row.key)
    setDraft({
      label: row.label, description: row.description,
      default_question: row.default_question,
      extract_system: row.extract_system, aggregate_system: row.aggregate_system,
    })
  }

  // A built-in can be read, not changed.
  const [viewing, setViewing] = useState(null)

  // Opened as a shortcut from the analysis view: open that template as soon as
  // the list has arrived. Once per key, so closing the editor doesn't reopen it.
  const jumpedTo = useRef('')
  useEffect(() => {
    if (!editKey || !types) return
    if (jumpedTo.current === editKey) return
    const row = types.find(r => r.key === editKey)
    if (!row || !row.editable) return
    jumpedTo.current = editKey
    startEdit(row)
  })

  const field = (k) => draft[k] ?? ''
  const setField = (k, v) => setDraft(d => ({ ...d, [k]: v }))
  const editRow = types?.find(r => r.key === editing)
  // While a template is being written, it is the only thing on the panel.
  const composing = creating || !!wizard

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ fontSize: 20, fontWeight: 600, color: C.text }}>Administrer analysemaler</div>
        <button onClick={onBackToSearch} title="Lukk" aria-label="Lukk" style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: 28, height: 28, cursor: 'pointer', fontSize: 17, lineHeight: 1, flexShrink: 0,
        }}>×</button>
      </div>

      {!composing && (
        <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 16, maxWidth: 620 }}>
          Analysemalene bestemmer hva en aggregert analyse ser etter. Innebygde maler
          kan få nye instruksjoner og tilbakestilles; egne maler kan i tillegg
          omdøpes og slettes.
        </div>
      )}

      {!creating && !wizard && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button onClick={() => { setWizard({}); setErr('') }} style={btn.primary}>
              + Ny analysemal (veiviser)
            </button>
            <button onClick={() => { setCreating(true); setErr('') }} style={btn.ghost}>
              + Enkel mal
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: C.textFaint, marginTop: 6, lineHeight: 1.6, maxWidth: 620 }}>
            Veiviseren spør hva analysen skal se etter og hvilke felt den skal svare
            med, og skriver instruksjonene av svarene — som Strategisk risiko.
            «Enkel mal» er to instruksjoner skrevet for hånd, med én liste som svar.
          </div>
        </div>
      )}

      {wizard && (
        <TemplateWizard
          base={base}
          initial={wizard.meta ? wizard : null}
          onCancel={() => { setWizard(null); setErr('') }}
          onDone={async () => { setWizard(null); await after() }}
        />
      )}

      {creating && (
        <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 10 }}>Ny analysemal</div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 14px', marginBottom: 12 }}>
            <div>
              <div style={{ ...metaLabel, marginBottom: 4 }}>Navn</div>
              <input value={form.label} onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
                placeholder="f.eks. Tiltak og anbefalinger" style={inp.text} />
            </div>
            <div>
              <div style={{ ...metaLabel, marginBottom: 4 }}>Nøkkel</div>
              <input value={form.key} onChange={e => setForm(f => ({ ...f, key: e.target.value }))}
                placeholder="tiltak" spellCheck={false}
                style={{ ...inp.text, fontFamily: 'monospace' }} />
              <div style={{ fontSize: 11, color: C.textFaint, marginTop: 3 }}>
                Små bokstaver, tall og understrek. Kan ikke endres senere.
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ ...metaLabel, marginBottom: 4 }}>Beskrivelse</div>
              <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Vises under navnet når analysetypen velges" style={inp.text} />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ ...metaLabel, marginBottom: 4 }}>Bygg på en eksisterende mal</div>
              <select value={form.copy_from} onChange={e => setForm(f => ({ ...f, copy_from: e.target.value }))}
                style={{ ...inp.text, cursor: 'pointer' }}>
                <option value="">Start tom</option>
                {(types || []).map(r => (
                  <option key={r.key} value={r.key}>{r.label || r.key}</option>
                ))}
              </select>
              <div style={{ fontSize: 11, color: C.textFaint, marginTop: 3 }}>
                Kopierer instruksjonene fra malen du velger, så du kan justere dem
                i stedet for å skrive dem fra bunnen.
              </div>
            </div>
          </div>

          {!form.copy_from && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                <button
                  onClick={suggest}
                  disabled={suggesting || !form.description.trim()}
                  title={form.description.trim()
                    ? 'La AI skrive et utkast ut fra beskrivelsen'
                    : 'Skriv en beskrivelse først — den er grunnlaget for forslaget'}
                  style={{ ...btn.ghost, ...(suggesting || !form.description.trim() ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
                  {suggesting ? <>Foreslår<LoadingDots /></> : 'Foreslå instruksjoner'}
                </button>
                <span style={{ fontSize: 11.5, color: C.textFaint }}>
                  Utkast basert på beskrivelsen. Les gjennom og juster før du oppretter.
                </span>
              </div>

              <div style={{ ...metaLabel, marginBottom: 3 }}>Instruksjon per dokument</div>
              <AutoTextarea value={form.extract_system}
                onChange={e => setForm(f => ({ ...f, extract_system: e.target.value }))}
                spellCheck={false} style={{
                  width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                  minHeight: 70, padding: '8px 12px', borderRadius: 8, fontSize: 12,
                  background: C.surface, color: C.text, border: `1px solid ${C.border}`,
                  fontFamily: 'monospace', lineHeight: 1.5, outline: 'none', marginBottom: 10,
                }} />

              <div style={{ ...metaLabel, marginBottom: 3 }}>Instruksjon for oppsummeringen</div>
              <AutoTextarea value={form.aggregate_system}
                onChange={e => setForm(f => ({ ...f, aggregate_system: e.target.value }))}
                spellCheck={false} style={{
                  width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                  minHeight: 70, padding: '8px 12px', borderRadius: 8, fontSize: 12,
                  background: C.surface, color: C.text, border: `1px solid ${C.border}`,
                  fontFamily: 'monospace', lineHeight: 1.5, outline: 'none',
                }} />
              <div style={{ fontSize: 11, color: C.textFaint, marginTop: 4, lineHeight: 1.6 }}>
                Må be om JSON på formen {'{{"items": [{{"label": …, "description": …, "sources": […]}}]}}'} —
                med doble klammer, siden teksten kjøres gjennom en mal før den sendes til modellen.
              </div>
            </div>
          )}

          {err && <div style={{ fontSize: 12, color: C.danger, marginBottom: 10 }}>{err}</div>}

          <div style={{ display: 'flex', gap: 8 }}>
            {(() => {
              // Either copy the instructions from somewhere, or supply them.
              const ready = form.key.trim() && form.label.trim() &&
                (form.copy_from || (form.extract_system.trim() && form.aggregate_system.trim()))
              return (
                <button onClick={create} disabled={busy || !ready}
                  title={ready ? undefined : 'Fyll inn navn, nøkkel og enten en mal å bygge på eller begge instruksjonene'}
                  style={{ ...btn.primary, ...(busy || !ready ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
                  {busy ? 'Oppretter…' : 'Opprett'}
                </button>
              )
            })()}
            <button onClick={() => { setCreating(false); setErr('') }} disabled={busy} style={btn.ghost}>Avbryt</button>
          </div>
        </div>
      )}

      <TemplateList
        composing={composing}
        indexes={indexes}
        bank={bank}
        selectBank={selectBank}
        types={types}
        bankName={bankName}
        bankMap={bankMap}
        bankPick={bankPick}
        setBankPick={setBankPick}
        busy={busy}
        startEdit={startEdit}
        setBuiltin={setBuiltin}
        remove={remove}
        setViewing={setViewing}
        saveBank={saveBank}
        bankMsg={bankMsg}
      />

      {err && !composing && <div style={{ fontSize: 12, color: C.danger, marginBottom: 10 }}>{err}</div>}

      <InstructionsViewerModal viewing={viewing} setViewing={setViewing} />

      <InstructionsEditorModal
        editing={editing}
        busy={busy}
        setEditing={setEditing}
        editRow={editRow}
        field={field}
        setField={setField}
        err={err}
        save={save}
      />
    </div>
  )
}
