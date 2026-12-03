import { LoadingDots } from '../../components/LoadingDots.jsx'
import { Modal } from '../../components/Modal.jsx'
import { btn } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// Deleting a bank, confirmed by typing its key.
export function DeleteBankModal({ deleteOpen, deleteBusy, setDeleteOpen, bankName, indexName, entries, deleteName, setDeleteName, deleteErr, deleteBank }) {
  return (
    <Modal
      open={deleteOpen}
      onClose={() => { if (!deleteBusy) setDeleteOpen(false) }}
      title="Slett dokumentbank"
      subtitle={bankName(indexName)}
      width={520}>
      <div style={{
        padding: '10px 12px', borderRadius: 8, marginBottom: 14,
        background: C.dangerBg, border: `1px solid ${C.danger}`,
        fontSize: 13, color: C.text, lineHeight: 1.6,
      }}>
        <strong>Dette kan ikke angres.</strong> Alt som hører til «{bankName(indexName)}» slettes permanent:
        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          <li>{entries == null ? 'alle' : entries.length} oppføringer i dokumentlisten</li>
          <li>opplastede filer på serveren som ingen annen dokumentbank bruker</li>
          <li>den bygde dokumentbanken (vektorindeksen) og kopiene i skylagringen</li>
        </ul>
      </div>

      <label htmlFor="delete-confirm" style={{ display: 'block', fontSize: 13, color: C.textMute, marginBottom: 6 }}>
        Skriv <strong style={{ color: C.text }}>{indexName}</strong> for å bekrefte:
      </label>
      <input
        id="delete-confirm"
        autoFocus
        value={deleteName}
        onChange={e => setDeleteName(e.target.value)}
        disabled={deleteBusy}
        spellCheck={false}
        style={{
          width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
          border: `1.5px solid ${C.borderHi}`, background: C.surface, color: C.text,
          fontSize: 14, fontFamily: 'monospace', outline: 'none',
        }}
      />

      {deleteErr && <div style={{ fontSize: 12, color: C.danger, marginTop: 10 }}>{deleteErr}</div>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 18 }}>
        <button
          onClick={deleteBank}
          disabled={deleteBusy || deleteName !== indexName}
          style={{
            ...btn.danger,
            ...(deleteBusy || deleteName !== indexName
              ? { opacity: 0.5, cursor: 'not-allowed' }
              : { background: C.danger, color: '#fff', borderColor: C.danger }),
          }}>
          {deleteBusy ? <>Sletter<LoadingDots /></> : 'Slett permanent'}
        </button>
        <button onClick={() => setDeleteOpen(false)} disabled={deleteBusy} style={btn.ghost}>Avbryt</button>
      </div>
    </Modal>
  )
}
