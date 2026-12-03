import { AutoTextarea } from '../../components/AutoTextarea.jsx'
import { Modal } from '../../components/Modal.jsx'
import { DISCARD_EDIT } from '../../content/copy.js'
import { btn, inp } from '../../theme/styles.js'
import { C, metaLabel } from '../../theme/theme.js'

// Editing a template's instructions — and, for one made here, its name,
// description and default question. Escape, the backdrop and «×» ask before
// they throw away changes; «Avbryt» is the explicit way out.
export function InstructionsEditorModal({ editing, busy, setEditing, dirty, editRow, field, setField, err, save }) {
  return (
    <Modal
      open={!!editing}
      onClose={() => {
        if (busy || (dirty && !window.confirm(DISCARD_EDIT))) return
        setEditing(null)
      }}
      title={editRow?.custom ? 'Rediger analysemal' : 'Rediger instruksjoner'}
      subtitle={editRow?.label || editing}
      width={720}>
      {editRow && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {editRow.custom && (
            <>
              <div>
                <div style={{ ...metaLabel, marginBottom: 4 }}>Navn</div>
                <input value={field('label')} onChange={e => setField('label', e.target.value)} style={inp.text} />
              </div>
              <div>
                <div style={{ ...metaLabel, marginBottom: 4 }}>Beskrivelse</div>
                <input value={field('description')} onChange={e => setField('description', e.target.value)} style={inp.text} />
              </div>
              <div>
                <div style={{ ...metaLabel, marginBottom: 4 }}>Standardspørsmål</div>
                <input value={field('default_question')} onChange={e => setField('default_question', e.target.value)} style={inp.text} />
                <div style={{ fontSize: 11, color: C.textFaint, marginTop: 3 }}>
                  Brukes når analysen kjøres uten at du skriver inn et spørsmål.
                </div>
              </div>
            </>
          )}

          <div>
            <div style={{ ...metaLabel, marginBottom: 3 }}>Instruksjon per dokument</div>
            <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 5 }}>
              Styrer hva som hentes ut av hvert enkelt dokument.
            </div>
            <AutoTextarea value={field('extract_system')} onChange={e => setField('extract_system', e.target.value)}
              spellCheck={false} style={{
                width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                padding: '8px 12px', borderRadius: 8, fontSize: 12, background: C.surface, color: C.text,
                border: `1px solid ${C.border}`, fontFamily: 'monospace', lineHeight: 1.5, outline: 'none',
              }} />
          </div>

          <div>
            <div style={{ ...metaLabel, marginBottom: 3 }}>Instruksjon for oppsummeringen</div>
            <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 5 }}>
              Styrer hvordan funnene fra alle dokumentene settes sammen. Må be om
              JSON på formen {'{"items": [{"label": …, "description": …, "sources": […]}]}'} —
              det er den formen visningen tegner.
            </div>
            <AutoTextarea value={field('aggregate_system')} onChange={e => setField('aggregate_system', e.target.value)}
              spellCheck={false} style={{
                width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                padding: '8px 12px', borderRadius: 8, fontSize: 12, background: C.surface, color: C.text,
                border: `1px solid ${C.border}`, fontFamily: 'monospace', lineHeight: 1.5, outline: 'none',
              }} />
          </div>

          {err && <div style={{ fontSize: 12, color: C.danger }}>{err}</div>}

          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button onClick={save} disabled={busy} style={btn.primary}>{busy ? 'Lagrer…' : 'Lagre'}</button>
            <button onClick={() => setEditing(null)} disabled={busy} style={btn.ghost}>Avbryt</button>
          </div>
        </div>
      )}
    </Modal>
  )
}
