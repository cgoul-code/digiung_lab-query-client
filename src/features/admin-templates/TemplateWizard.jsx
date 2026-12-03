import { useEffect, useState } from 'react'
import { composeTemplate, saveQueryType } from '../../api/adminTemplates.js'
import { readJson } from '../../api/client.js'
import { AutoTextarea } from '../../components/AutoTextarea.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { DEFAULT_AGG_OPPDRAG, RISK_EXAMPLE, WIZARD_STEPS } from '../../content/templateWizard.js'
import { btn, inp, ui } from '../../theme/styles.js'
import { C, card } from '../../theme/theme.js'
import { ConceptRows } from './wizard/ConceptRows.jsx'
import { FieldRows } from './wizard/FieldRows.jsx'
import { WizardArea } from './wizard/WizardArea.jsx'
import { WizardSection } from './wizard/WizardSection.jsx'
import { WizardStepNav } from './wizard/WizardStepNav.jsx'
import { adoptWizard } from './wizardModel.js'

// `initial` reopens a template the veiviser built; absent, it starts a new one.
export function TemplateWizard({ base, initial, onCancel, onDone, onDirtyChange }) {
  const [step, setStep] = useState(0)
  const [meta, setMeta] = useState(initial?.meta || { key: '', label: '', description: '', default_question: '' })
  const [w, setW] = useState(() => adoptWizard(initial?.wizard))
  const [preview, setPreview] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const editingKey = initial?.meta?.key || null
  // The answers the veiviser opened on: anything else is work that closing the
  // panel would throw away.
  const [start] = useState(() => JSON.stringify({ meta, w }))
  const dirty = JSON.stringify({ meta, w }) !== start
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])

  const set = (patch) => setW(prev => ({ ...prev, ...patch }))

  const loadExample = () => {
    setW(adoptWizard(RISK_EXAMPLE.wizard))
    setMeta(m => ({
      key: m.key || RISK_EXAMPLE.key,
      label: m.label || RISK_EXAMPLE.label,
      description: m.description || RISK_EXAMPLE.description,
      default_question: m.default_question || RISK_EXAMPLE.default_question,
    }))
    setPreview(null)
    setErr('')
  }

  // Rows carry UI-only bookkeeping; the server gets the fields and nothing else.
  // `tone` is only written for the lists that can show one. A template saved
  // from here therefore sheds a colour, or an excluded field, left over from
  // when those were settings — rather than keeping a state with no control.
  const cleanRows = (rows, { tone = false } = {}) => (rows || [])
    .filter(r => (r.key || '').trim() || (r.label || '').trim())
    .map(r => {
      const out = { key: (r.key || '').trim(), label: (r.label || '').trim() }
      if ((r.beskrivelse || '').trim()) out.beskrivelse = r.beskrivelse.trim()
      if (r.lead) out.lead = true
      if (tone && r.tone) out.tone = r.tone
      return out
    })

  const payload = () => ({
    ...w,
    agg_rules: (w.agg_rules || [])
      .filter(r => (r.text || '').trim())
      .map(r => ({ text: r.text.trim(), on: r.on !== false })),
    begreper: (w.begreper || []).filter(b => (b.term || '').trim()),
    doc_fields: cleanRows(w.doc_fields),
    doc_notes: cleanRows(w.doc_notes),
    agg_item_fields: cleanRows(w.agg_item_fields, { tone: true }),
    agg_top_fields: cleanRows(w.agg_top_fields),
  })

  const compose = async () => {
    setBusy(true); setErr(''); setPreview(null)
    try {
      const res = await composeTemplate(base, payload())
      const data = await readJson(res)
      setPreview(data)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const goStep = (n) => {
    if (n === 2) {
      setW(prev => (prev.agg_oppdrag || '').trim() ? prev : { ...prev, agg_oppdrag: DEFAULT_AGG_OPPDRAG })
    }
    setStep(n)
    // Reaching the review by any route writes the text afresh from the answers.
    if (n === 3) compose()
  }

  const goReview = () => goStep(3)

  const setRule = (i, patch) => setW(prev => ({
    ...prev, agg_rules: prev.agg_rules.map((r, j) => (j === i ? { ...r, ...patch } : r)),
  }))
  const addRule = () => setW(prev => ({ ...prev, agg_rules: [...(prev.agg_rules || []), { text: '', on: true }] }))
  const removeRule = (i) => setW(prev => ({ ...prev, agg_rules: prev.agg_rules.filter((_, j) => j !== i) }))
  const conceptNames = (w.begreper || []).map(b => (b.term || '').trim()).filter(Boolean)
  const ruleRow = {
    display: 'flex', alignItems: 'flex-start', gap: 8,
    fontSize: 12.5, color: C.text, lineHeight: 1.5, cursor: 'pointer',
  }

  const save = async () => {
    setBusy(true); setErr('')
    try {
      const res = await saveQueryType(base, editingKey, { ...meta, wizard: payload() })
      await readJson(res)
      await onDone()
    } catch (e) { setErr(e.message); setBusy(false) }
  }

  const ready = meta.key.trim() && meta.label.trim()
    && w.oppdrag.trim() && w.agg_oppdrag.trim()
    && cleanRows(w.doc_fields).length && cleanRows(w.agg_item_fields).length

  return (
    <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 4, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>
          {editingKey ? `Rediger «${meta.label || editingKey}»` : 'Ny analysemal — veiviser'}
        </div>
        {!editingKey && (
          <button onClick={loadExample} style={btn.ghost}
            title="Fyller inn hele veiviseren med Strategisk risiko, som du kan endre">
            Fyll inn eksempel: Strategisk risiko
          </button>
        )}
      </div>
      <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.6, marginBottom: 14, maxWidth: 640 }}>
        Malen kjøres i to steg: først leses hvert dokument for seg, så slås funnene
        sammen på tvers. Du beskriver hva hvert steg skal gjøre og hvilke felt det
        skal svare med — instruksjonene skrives ut av det, og du ser dem før du lagrer.
      </div>

      <WizardStepNav step={step} steps={WIZARD_STEPS} onStep={goStep} />

      {step === 0 && (
        <>
          <WizardSection title="Navn og nøkkel">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '10px 14px' }}>
              <div>
                <div style={ui.wzLabel}>Navn</div>
                <input value={meta.label} onChange={e => setMeta(m => ({ ...m, label: e.target.value }))}
                  placeholder="f.eks. Strategisk risiko" style={inp.text} />
              </div>
              <div>
                <div style={ui.wzLabel}>Nøkkel</div>
                <input value={meta.key} disabled={!!editingKey}
                  onChange={e => setMeta(m => ({ ...m, key: e.target.value }))}
                  placeholder="strategisk_risiko" spellCheck={false}
                  style={{ ...inp.text, fontFamily: 'monospace', ...(editingKey ? { opacity: 0.6 } : {}) }} />
                <div style={ui.wzHint}>
                  {editingKey
                    ? 'Nøkkelen er malens identitet og kan ikke endres.'
                    : 'Små bokstaver, tall og understrek. Kan ikke endres senere.'}
                </div>
              </div>
            </div>
          </WizardSection>

          <WizardSection title="Beskrivelse"
            hint="Vises under navnet når malen velges i analysevisningen.">
            <input value={meta.description} onChange={e => setMeta(m => ({ ...m, description: e.target.value }))}
              placeholder="Analysekjede per dokument: driver → sårbarhet → konsekvens → risiko" style={inp.text} />
          </WizardSection>

          <WizardSection title="Standardspørsmål"
            hint="Spørsmålet analysen kjører på når feltet over søkeboksen står tomt.">
            <input value={meta.default_question} onChange={e => setMeta(m => ({ ...m, default_question: e.target.value }))}
              placeholder="Hvilke strategiske drivere, sårbarheter, konsekvenser og risikoer fremgår av dokumentet?"
              style={inp.text} />
          </WizardSection>
        </>
      )}

      {step === 1 && (
        <>
          <WizardSection title="Hvem modellen er"
            hint="Valgfritt. Én setning om rollen analysen skal ha.">
            <WizardArea value={w.rolle} onChange={e => set({ rolle: e.target.value })}
              placeholder="Du er en analyseassistent for strategisk risikoanalyse i Helsedirektoratet."
              minHeight={44} />
          </WizardSection>

          <WizardSection title="Hva spørringen skal være"
            hint="Hva modellen skal gjøre med hvert enkelt dokument — oppdraget, og gjerne rekkefølgen det skal løses i."
          >
            <WizardArea value={w.oppdrag} onChange={e => set({ oppdrag: e.target.value })}
              placeholder={'Du analyserer ett kildedokument om gangen og utleder mulige strategiske risikoer.\nArbeid etter analysekjeden: kildefunn -> driver -> sårbarhet -> konsekvens -> risiko.'}
              minHeight={80} />
          </WizardSection>

          <WizardSection title="Svarstilen"
            hint="Hvordan svaret skal formuleres — og hva det ikke skal gjøre. Dette er stedet for «ikke foreslå tiltak» og «unngå dramatisering»."
          >
            <WizardArea value={w.svarstil} onChange={e => set({ svarstil: e.target.value })}
              placeholder="Bruk et nøkternt, presist og direktoratstilpasset språk. Ikke foreslå tiltak. Unngå konsulentspråk og bastante konklusjoner."
              minHeight={70} />
          </WizardSection>

          <WizardSection title="Sentrale begrep"
            hint="Begrepene analysen må holde adskilt. Definer dem her, så blandes de ikke sammen i svaret — det er dette som skiller en driver fra en risiko."
          >
            <ConceptRows rows={w.begreper} onChange={v => set({ begreper: v })} />
          </WizardSection>

          <WizardSection title="Hva som skal returneres per dokument"
            hint="Hvert felt blir en liste i JSON-svaret, og en overskrift i analysen — i rekkefølgen du setter dem. Det øverste feltet står for dokumentet: det er det som vises under hvert funn i «Analyse per funn» og i rapporten. Alle feltene sendes videre til oppsummeringen."
          >
            <FieldRows rows={w.doc_fields} onChange={v => set({ doc_fields: v })}
              taken={(w.doc_notes || []).map(f => f.key)} />
          </WizardSection>

          <WizardSection title="Vurderinger per dokument"
            hint="Valgfritt. Felt som svarer med én tekst i stedet for en liste — en relevansvurdering, en vurdering av kildegrunnlaget. Rekkefølgen her er rekkefølgen i resultatet. Vurderinger over «Listene per dokument» vises også under hvert funn i «Analyse per funn»."
          >
            <FieldRows rows={w.doc_notes} onChange={v => set({ doc_notes: v })}
              anchor={{ label: 'Listene per dokument' }} itemName="Vurdering"
              taken={(w.doc_fields || []).map(f => f.key)}
              addLabel="+ Legg til vurdering" />
          </WizardSection>

          <WizardSection title="Når dokumentet ikke er relevant"
            hint="Innledningen til regelen som lar modellen si fra at et dokument ikke hører hjemme i analysen.">
            <input value={w.irrelevant_regel} onChange={e => set({ irrelevant_regel: e.target.value })}
              placeholder="Hvis dokumentet ikke er relevant for strategisk risiko" style={inp.text} />
            <div style={ui.wzHint}>Settes sammen til: «… , svar: {'{"relevant": false}'}».</div>
          </WizardSection>
        </>
      )}

      {step === 2 && (
        <>
          <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.6, marginBottom: 16, maxWidth: 640 }}>
            Oppsummeringen får analysene fra alle dokumentene og slår dem sammen til
            én liste. Instruksjonen for den skrives av svarene under, på samme måte
            som instruksjonen per dokument.
          </div>

          <WizardSection title="Hvem modellen er"
            hint="Valgfritt. Rollen i oppsummeringen — den kan godt være en annen enn den som leser dokumentene.">
            <WizardArea value={w.agg_rolle} onChange={e => set({ agg_rolle: e.target.value })}
              placeholder="Du er analytiker i risikoteamet." minHeight={44} />
          </WizardSection>

          <WizardSection title="Hva oppsummeringen skal gjøre"
            hint="Hva modellen skal lage av analysene per dokument.">
            <WizardArea value={w.agg_oppdrag} onChange={e => set({ agg_oppdrag: e.target.value })}
              placeholder="Du får analyser per dokument og skal lage en syntese på tvers: en samlet oversikt over mulige strategiske risikoområder."
              minHeight={60} />
          </WizardSection>

          <WizardSection title="Hvordan funnene slås sammen"
            hint="Reglene står i instruksjonen slik de er skrevet her. Hak av hvilke som gjelder, endre teksten, slett dem du ikke vil ha, eller legg til egne.">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(w.agg_rules || []).map((r, i) => {
                const on = r.on !== false
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="checkbox" checked={on} onChange={() => setRule(i, { on: !on })}
                      title="Ta med denne regelen i oppsummeringen"
                      style={{ cursor: 'pointer', flexShrink: 0 }} />
                    <input value={r.text} onChange={e => setRule(i, { text: e.target.value })}
                      placeholder="Skriv en regel for hvordan funnene slås sammen"
                      style={{ ...inp.text, flex: 1, opacity: on ? 1 : 0.55 }} />
                    <button type="button" onClick={() => removeRule(i)} title="Slett regelen"
                      style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 6, cursor: 'pointer',
                        border: `1px solid ${C.border}`, background: C.surface, color: C.textFaint,
                        fontSize: 13, lineHeight: 1 }}>✕</button>
                  </div>
                )
              })}
              {!(w.agg_rules || []).length && (
                <div style={{ fontSize: 12, color: C.textFaint, fontStyle: 'italic' }}>
                  Ingen regler ennå — oppsummeringen styres da bare av teksten over.
                </div>
              )}
              <button type="button" onClick={addRule} style={{ ...btn.ghost, alignSelf: 'flex-start', marginTop: 2 }}>
                + Legg til regel
              </button>

              <label style={{ ...ruleRow, marginTop: 6, ...(conceptNames.length ? {} : { opacity: 0.55, cursor: 'not-allowed' }) }}>
                <input type="checkbox"
                  checked={conceptNames.length > 0 && !!w.agg_begreper}
                  disabled={!conceptNames.length}
                  onChange={() => set({ agg_begreper: !w.agg_begreper })} style={{ marginTop: 3, cursor: 'inherit' }} />
                <span>
                  Hold de sentrale begrepene adskilt
                  <span style={{ display: 'block', fontSize: 11, color: C.textFaint, marginTop: 1 }}>
                    {conceptNames.length
                      ? `Definisjonene fra «Per dokument» tas med: ${conceptNames.join(', ')}.`
                      : 'Ingen begrep er definert under «Per dokument».'}
                  </span>
                </span>
              </label>
            </div>
          </WizardSection>

          <WizardSection title="Svarstilen"
            hint="Hvordan oppsummeringen skal formuleres — og hva den ikke skal gjøre.">
            <label style={{ ...ruleRow, marginBottom: 8 }}>
              <input type="checkbox" checked={!!w.agg_svarstil_lik}
                onChange={() => set({ agg_svarstil_lik: !w.agg_svarstil_lik })}
                style={{ marginTop: 3, cursor: 'pointer' }} />
              <span>Samme som per dokument</span>
            </label>
            {w.agg_svarstil_lik ? (
              <div style={{
                fontSize: 12, color: C.textMute, lineHeight: 1.6, whiteSpace: 'pre-wrap',
                padding: '8px 12px', border: `1px dashed ${C.border}`, borderRadius: 8,
              }}>
                {w.svarstil.trim() || 'Ingen svarstil er skrevet under «Per dokument», så oppsummeringen får ingen heller.'}
              </div>
            ) : (
              <WizardArea value={w.agg_svarstil} onChange={e => set({ agg_svarstil: e.target.value })}
                placeholder="Bruk et nøkternt og presist språk. Ikke foreslå tiltak." minHeight={60} />
            )}
          </WizardSection>

          <WizardSection title="Felt per funn"
            hint="Hvert funn i oppsummeringen får et navn, en beskrivelse og kildene sine automatisk. Feltene her kommer i tillegg, og er det funnet faktisk består av."
          >
            <FieldRows rows={w.agg_item_fields} onChange={v => set({ agg_item_fields: v })} tone
              taken={(w.agg_top_fields || []).map(f => f.key)} />
          </WizardSection>

          <WizardSection title="Felt på tvers av funnene"
            hint="Valgfritt. Lister som hører til oppsummeringen som helhet i stedet for til ett funn — mønstre, kunnskapshull, spørsmål å ta videre. Rekkefølgen her er rekkefølgen i resultatet."
          >
            <FieldRows rows={w.agg_top_fields} onChange={v => set({ agg_top_fields: v })}
              anchor={{ label: 'Listen med funn' }}
              taken={(w.agg_item_fields || []).map(f => f.key)} />
          </WizardSection>

          <WizardSection title="Hva et funn heter">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 10 }}>
              <div>
                <div style={ui.wzLabel}>I opptellingen</div>
                <input value={w.items_label} onChange={e => set({ items_label: e.target.value })}
                  placeholder="risikoområder" style={inp.text} />
                <div style={ui.wzHint}>Flertall, liten forbokstav: «12 risikoområder».</div>
              </div>
              <div>
                <div style={ui.wzLabel}>Navnet på ett funn</div>
                <input value={w.item_label} onChange={e => set({ item_label: e.target.value })}
                  placeholder="Kort navn på risikoområde/tema" style={inp.text} />
                <div style={ui.wzHint}>Beskriver for modellen hva overskriften skal være.</div>
              </div>
              <div>
                <div style={ui.wzLabel}>Beskrivelsen av ett funn</div>
                <input value={w.item_beskrivelse} onChange={e => set({ item_beskrivelse: e.target.value })}
                  placeholder="1-3 setninger" style={inp.text} />
              </div>
            </div>
          </WizardSection>
        </>
      )}

      {step === 3 && (
        <>
          <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 12, maxWidth: 640 }}>
            Dette er instruksjonene svarene dine ble til — teksten analysen faktisk
            kjører på. Er noe feil, gå tilbake og endre svaret, så skrives den om.
          </div>
          {busy && !preview && <div style={{ fontSize: 13, color: C.textMute }}>Skriver instruksjonene<LoadingDots /></div>}
          {preview && [
            ['Instruksjon per dokument', preview.extract_system],
            ['Instruksjon for oppsummeringen', preview.aggregate_system],
          ].map(([label, text]) => (
            <div key={label} style={{ marginBottom: 12 }}>
              <div style={ui.wzLabel}>{label}</div>
              <AutoTextarea value={text || ''} readOnly spellCheck={false} style={{
                width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                padding: '8px 12px', borderRadius: 8, fontSize: 12,
                border: `1px solid ${C.border}`, fontFamily: 'monospace', lineHeight: 1.5,
                outline: 'none', background: C.bg, color: C.textMute, cursor: 'default',
              }} />
            </div>
          ))}
          {preview && (
            <div style={ui.wzHint}>
              Doble klammer i oppsummeringen er riktig — teksten kjøres gjennom en
              mal før den sendes, og modellen ser enkle klammer.
            </div>
          )}
        </>
      )}

      {err && <div style={{ fontSize: 12, color: C.danger, margin: '10px 0', lineHeight: 1.6 }}>{err}</div>}

      <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
        {step > 0 && <button onClick={() => goStep(step - 1)} disabled={busy} style={btn.ghost}>← Tilbake</button>}
        {step < 2 && <button onClick={() => goStep(step + 1)} style={btn.primary}>Neste →</button>}
        {step === 2 && (
          <button onClick={goReview} disabled={busy} style={btn.primary}>
            {busy ? 'Skriver…' : 'Se over →'}
          </button>
        )}
        {step === 3 && (
          <button onClick={save} disabled={busy || !ready || !preview}
            title={ready ? undefined : 'Fyll inn navn, nøkkel, begge instruksjonene og minst ett felt hvert sted'}
            style={{ ...btn.primary, ...(busy || !ready || !preview ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}>
            {busy ? 'Lagrer…' : (editingKey ? 'Lagre endringer' : 'Opprett analysemal')}
          </button>
        )}
        <button onClick={onCancel} disabled={busy} style={btn.ghost}>Avbryt</button>
      </div>
    </div>
  )
}
