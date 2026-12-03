import { AutoTextarea } from '../../components/AutoTextarea.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { btn, inp } from '../../theme/styles.js'
import { C, card, metaLabel } from '../../theme/theme.js'

// «Enkel mal»: two instructions written by hand, or copied from another mal.
export function SimpleTemplateForm({ form, setForm, types, suggest, suggesting, err, busy, create, setCreating, setErr }) {
  const narrow = useNarrow()
  return (
    <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
      <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 10 }}>Ny analysemal</div>

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : '1fr 1fr', gap: '10px 14px', marginBottom: 12 }}>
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
  )
}
