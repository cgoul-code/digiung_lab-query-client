import { useBankName } from '../../app/contexts.js'
import { Modal } from '../../components/Modal.jsx'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { C } from '../../theme/theme.js'

// The bank's example questions. Picking one only fills the question field:
// the person still reads it, edits it if they like, and starts the run.
export function ExamplesDialog({ open, onClose, examples, indexName, onPick }) {
  const narrow = useNarrow()
  const bankName = useBankName()
  return (
    <Modal open={open} onClose={onClose} title="Eksempler på spørsmål"
      subtitle={indexName ? `Dokumentbank: ${bankName(indexName)}` : undefined} width={560}>
      <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {examples.map((q, i) => (
          <li key={i}>
            <button type="button" onClick={() => onPick(q)} style={{
              width: '100%', padding: '10px 14px', fontSize: 14, textAlign: 'left', lineHeight: 1.4,
              background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8,
              color: C.text, cursor: 'pointer', fontFamily: 'inherit', minHeight: narrow ? 44 : undefined,
            }}>{q}</button>
          </li>
        ))}
      </ul>
      <div style={{ fontSize: 12, color: C.textFaint, marginTop: 14 }}>
        Spørsmålet havner i feltet, så du kan justere det før du kjører.
      </div>
    </Modal>
  )
}
