import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createSkill, deleteSkill, fetchAdminSkills, saveBankSkills, updateSkill,
} from '../../api/adminSkills.js'
import { readJson } from '../../api/client.js'
import { useBankName } from '../../app/contexts.js'
import { AutoTextarea } from '../../components/AutoTextarea.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { downloadText } from '../../lib/download.js'
import { skillToMarkdown } from '../../lib/markdownExport.js'
import { btn, inp } from '../../theme/styles.js'
import { C, card } from '../../theme/theme.js'

const EMPTY_SKILL = { label: '', description: '', top_k: 10, dialog: false, prompt: '' }

export function SkillsAdmin({ server, indexes, currentIndex, onBackToSearch, onChanged, onDirtyChange, editKey }) {
  const bankName = useBankName()
  const base = server.replace(/\/$/, '')
  const [skills, setSkills]   = useState(null)
  const [err, setErr]         = useState('')
  const [msg, setMsg]         = useState('')
  const [busy, setBusy]       = useState(false)
  // null when closed; '' for a new skill, otherwise the key being edited.
  const [editing, setEditing] = useState(null)
  const [draft, setDraft]     = useState(EMPTY_SKILL)
  // What the open form started from, so closing the panel can tell whether
  // anything typed would be lost.
  const [draftBase, setDraftBase] = useState(EMPTY_SKILL)
  const [bank, setBank]       = useState(currentIndex || '')
  const [bankPick, setBankPick] = useState(new Set())
  const fileRef = useRef(null)

  const load = useCallback(async () => {
    setErr('')
    try {
      const res = await fetchAdminSkills(base)
      const data = await readJson(res)
      setSkills(data.skills || [])
    } catch (e) { setErr(e.message); setSkills([]) }
  }, [base])

  useEffect(() => { load() }, [load])
  useEffect(() => { setBank(currentIndex || '') }, [currentIndex])
  useEffect(() => {
    setBankPick(new Set((skills || []).filter(s => (s.banks || []).includes(bank)).map(s => s.key)))
  }, [skills, bank])

  const call = async (request) => {
    const res = await request
    const data = await readJson(res)
    return data
  }

  const run = async (fn, done) => {
    setBusy(true); setErr(''); setMsg('')
    try { await fn(); await load(); await onChanged?.(); if (done) setMsg(done) }
    catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const saveBank = () => run(
    () => call(saveBankSkills(base, bank, [...bankPick])),
    `Lagret. «${bankName(bank)}» tilbyr ${bankPick.size} ${bankPick.size === 1 ? 'skill' : 'skills'}.`)

  const saveDraft = () => run(async () => {
    const topK = Number(draft.top_k)
    if (!Number.isInteger(topK) || topK < 1 || topK > 50) {
      throw new Error('Antall tekstbiter må være et heltall fra 1 til 50.')
    }
    const body = { label: draft.label, description: draft.description, top_k: topK, dialog: !!draft.dialog, prompt: draft.prompt }
    if (editing) await call(updateSkill(base, editing, body))
    else await call(createSkill(base, { ...body, banks: bank ? [bank] : [] }))
    setEditing(null)
  }, editing ? 'Skillen er lagret.' : (bank ? `Skillen er opprettet og slått på for «${bankName(bank)}».` : 'Skillen er opprettet.'))

  const remove = (s) => {
    if (!confirm(`Slette skillen «${s.label}»? Den forsvinner fra alle dokumentbanker.`)) return
    run(() => call(deleteSkill(base, s.key)), 'Skillen er slettet.')
  }

  // Each file becomes a skill of its own, switched on for the bank in view.
  const upload = (files) => run(async () => {
    for (const f of files) {
      const markdown = await f.text()
      const label = f.name.replace(/\.(md|markdown|txt)$/i, '')
      await call(createSkill(base, { markdown, banks: bank ? [bank] : [], ...(/^---/.test(markdown.trim()) || /^#\s/m.test(markdown) ? {} : { label }) }))
    }
  }, files.length === 1 ? 'Skillen er lastet opp.' : `${files.length} skills er lastet opp.`)

  const startEdit = (s) => {
    const start = { label: s.label, description: s.description || '', top_k: s.top_k, dialog: !!s.dialog, prompt: s.prompt }
    setEditing(s.key)
    setDraft(start)
    setDraftBase(start)
    setMsg(''); setErr('')
  }

  // Opened from the pencil on a skill tile: open that skill as soon as the list
  // has arrived. Once per opening, so closing the editor doesn't reopen it.
  const jumpedTo = useRef('')
  useEffect(() => {
    if (!editKey) { jumpedTo.current = ''; return }
    if (!skills || jumpedTo.current === editKey) return
    const s = skills.find(r => r.key === editKey)
    if (!s) return
    jumpedTo.current = editKey
    startEdit(s)
  })

  const dirty = editing !== null && JSON.stringify(draft) !== JSON.stringify(draftBase)
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])

  const field = { ...inp.text, marginBottom: 10 }
  const lbl = { display: 'block', fontSize: 12, fontWeight: 600, color: C.textMute, marginBottom: 4 }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <div style={{ fontSize: 20, fontWeight: 600, color: C.text }}>Administrer skills</div>
        <button onClick={onBackToSearch} title="Lukk" aria-label="Lukk" style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: 28, height: 28, fontSize: 17, lineHeight: 1, cursor: 'pointer',
        }}>×</button>
      </div>
      <div style={{ fontSize: 13, color: C.textMute, lineHeight: 1.6, marginBottom: 18 }}>
        En skill er en prompt som svarer på et spørsmål ut fra ett søk i hele dokumentbanken — raskere enn
        en analysemal, som leser hvert dokument for seg. Skills lagres som Markdown-filer: navn, beskrivelse
        og antall tekstbiter i toppen mellom <code>---</code>-linjer, og prompten under.
      </div>

      {err && <div style={{ fontSize: 13, color: C.danger, marginBottom: 12 }}>{err}</div>}
      {msg && <div style={{ fontSize: 13, color: C.success || C.accent, marginBottom: 12 }}>{msg}</div>}

      {/* Which skills the bank offers */}
      <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>Skills i dokumentbanken</div>
          <select value={bank} onChange={e => setBank(e.target.value)} style={{
            padding: '6px 10px', fontSize: 13, fontFamily: 'inherit', fontWeight: 600,
            border: `1px solid ${C.border}`, borderRadius: 8, background: C.surface, color: C.text, maxWidth: 320,
          }}>
            <option value="">Velg dokumentbank…</option>
            {(indexes || []).map(n => <option key={n} value={n}>{bankName(n)}</option>)}
          </select>
        </div>
        {!bank ? (
          <div style={{ fontSize: 13, color: C.textFaint }}>Velg en dokumentbank for å slå skills av og på.</div>
        ) : skills == null ? (
          <div style={{ fontSize: 13, color: C.textFaint }}>Henter<LoadingDots /></div>
        ) : skills.length === 0 ? (
          <div style={{ fontSize: 13, color: C.textFaint }}>Ingen skills ennå. Last opp en .md-fil eller lag en ny under.</div>
        ) : (
          <>
            {skills.map(s => (
              <label key={s.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '5px 0', cursor: 'pointer', fontSize: 13 }}>
                <input type="checkbox" checked={bankPick.has(s.key)} style={{ marginTop: 3 }}
                  onChange={e => setBankPick(prev => {
                    const next = new Set(prev)
                    e.target.checked ? next.add(s.key) : next.delete(s.key)
                    return next
                  })} />
                <span><strong>{s.label}</strong>{s.description && <span style={{ color: C.textMute }}> — {s.description}</span>}</span>
              </label>
            ))}
            <button onClick={saveBank} disabled={busy} style={{ ...btn.primary, marginTop: 10 }}>Lagre for denne banken</button>
          </>
        )}
      </div>

      {/* The skills themselves */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <button onClick={() => { setEditing(''); setDraft(EMPTY_SKILL); setDraftBase(EMPTY_SKILL); setMsg(''); setErr('') }} disabled={busy} style={btn.ghost}>+ Ny skill</button>
        <button onClick={() => fileRef.current?.click()} disabled={busy} style={btn.ghost}>↑ Last opp .md</button>
        <input ref={fileRef} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" multiple hidden
          onChange={e => { const files = [...(e.target.files || [])]; e.target.value = ''; if (files.length) upload(files) }} />
      </div>

      {editing !== null && (
        <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 10 }}>
            {editing ? `Rediger «${draft.label || editing}»` : 'Ny skill'}
          </div>
          <label style={lbl}>Navn</label>
          <input value={draft.label} onChange={e => setDraft(d => ({ ...d, label: e.target.value }))} style={field} placeholder="f.eks. Klinisk ammeveiledning" />
          <label style={lbl}>Beskrivelse (vises på ruten i søket)</label>
          <input value={draft.description} onChange={e => setDraft(d => ({ ...d, description: e.target.value }))} style={field} />
          <label style={lbl}>Antall tekstbiter fra banken (1–30)</label>
          <input type="number" min={1} max={50} value={draft.top_k}
            onChange={e => setDraft(d => ({ ...d, top_k: e.target.value }))} style={{ ...field, width: 100 }} />
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 12, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!draft.dialog} style={{ marginTop: 3 }}
              onChange={e => setDraft(d => ({ ...d, dialog: e.target.checked }))} />
            <span>
              <span style={{ fontSize: 13, color: C.text }}>Dialogbasert</span>
              <span style={{ display: 'block', fontSize: 12, color: C.textMute, lineHeight: 1.5 }}>
                Skillen kjører alltid som en samtale: den husker det som er spurt og svart, og kan stille
                oppklarende spørsmål tilbake når spørsmålet er uklart eller søket ikke finner noe.
              </span>
            </span>
          </label>
          <label style={lbl}>Prompt</label>
          <AutoTextarea value={draft.prompt} onChange={e => setDraft(d => ({ ...d, prompt: e.target.value }))}
            spellCheck={false} style={{
              width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden', minHeight: 220,
              padding: '8px 12px', borderRadius: 8, fontSize: 12.5, lineHeight: 1.6, fontFamily: 'inherit',
              background: C.surface, color: C.text, border: `1px solid ${C.border}`, outline: 'none',
            }} />
          <div style={{ fontSize: 11.5, color: C.textFaint, marginTop: 6, lineHeight: 1.5 }}>
            Serveren legger selv til at svaret skal bygge på utdragene fra banken, vise til dem som [1], [2] …,
            og si fra når de ikke er nok. Det trenger ikke stå i prompten.
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button onClick={saveDraft} disabled={busy} style={btn.primary}>{busy ? <>Lagrer<LoadingDots /></> : 'Lagre'}</button>
            <button onClick={() => setEditing(null)} disabled={busy} style={btn.ghost}>Avbryt</button>
          </div>
        </div>
      )}

      {(skills || []).map(s => (
        <div key={s.key} style={{ ...card, padding: '0.85rem 1.1rem', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{s.label}</div>
              {s.description && <div style={{ fontSize: 12.5, color: C.textMute, marginTop: 2 }}>{s.description}</div>}
              <div style={{ fontSize: 11.5, color: C.textFaint, marginTop: 4 }}>
                {s.top_k} tekstbiter · {s.dialog ? 'dialogbasert · ' : ''}{(s.banks || []).length
                  ? `på i ${(s.banks || []).map(bankName).join(', ')}`
                  : 'ikke slått på i noen bank'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => startEdit(s)} disabled={busy} style={btn.ghost}>Rediger</button>
              <button onClick={() => downloadText(`${s.key}.md`, skillToMarkdown(s))} style={btn.ghost} title="Last ned som Markdown-fil">↓ .md</button>
              <button onClick={() => remove(s)} disabled={busy} style={btn.danger}>Slett</button>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
