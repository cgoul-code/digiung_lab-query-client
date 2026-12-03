import { AutoTextarea } from '../../components/AutoTextarea.jsx'
import { Modal } from '../../components/Modal.jsx'
import { btn } from '../../theme/styles.js'
import { C, metaLabel } from '../../theme/theme.js'

// A built-in template's instructions, read-only.
export function InstructionsViewerModal({ viewing, setViewing }) {
  return (
    <Modal
      open={!!viewing}
      onClose={() => setViewing(null)}
      title="Instruksjonene i malen"
      subtitle={viewing?.label || viewing?.key}
      width={720}>
      {viewing && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 12, color: C.textMute, lineHeight: 1.6 }}>
            Dette er teksten analysen kjører på. Innebygde maler kan ikke endres —
            vil du ha en variant, lag en egen mal som bygger på denne.
          </div>
          {[['Instruksjon per dokument', viewing.extract_system],
            ['Instruksjon for oppsummeringen', viewing.aggregate_system]].map(([label, text]) => (
            <div key={label}>
              <div style={{ ...metaLabel, marginBottom: 4 }}>{label}</div>
              <AutoTextarea value={text || ''} readOnly spellCheck={false} style={{
                width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
                padding: '8px 12px', borderRadius: 8, fontSize: 12,
                border: `1px solid ${C.border}`, fontFamily: 'monospace', lineHeight: 1.5,
                outline: 'none', background: C.bg, color: C.textMute, cursor: 'default',
              }} />
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setViewing(null)} style={btn.ghost}>Lukk</button>
          </div>
        </div>
      )}
    </Modal>
  )
}
