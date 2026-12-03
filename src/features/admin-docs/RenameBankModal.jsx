import { LoadingDots } from '../../components/LoadingDots.jsx'
import { Modal } from '../../components/Modal.jsx'
import { btn } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// Renaming a bank: only the label changes, the key stays.
export function RenameBankModal({ renameOpen, renameBusy, setRenameOpen, bankName, indexName, renameBank, renameValue, setRenameValue, renameErr }) {
  return (
    <Modal
      open={renameOpen}
      onClose={() => { if (!renameBusy) setRenameOpen(false) }}
      title="Gi nytt navn"
      subtitle={bankName(indexName)}
      width={460}>
      <form onSubmit={renameBank}>
        <label htmlFor="rename-bank" style={{ display: 'block', fontSize: 13, color: C.textMute, marginBottom: 6 }}>
          Navnet dokumentbanken vises med:
        </label>
        <input
          id="rename-bank"
          autoFocus
          value={renameValue}
          onChange={e => setRenameValue(e.target.value)}
          disabled={renameBusy}
          maxLength={80}
          style={{
            width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
            border: `1.5px solid ${C.borderHi}`, background: C.surface, color: C.text,
            fontSize: 14, fontFamily: 'inherit', outline: 'none',
          }}
        />
        <div style={{ fontSize: 11.5, color: C.textFaint, marginTop: 6, lineHeight: 1.5 }}>
          Den tekniske nøkkelen <code>{indexName}</code> beholdes, så dokumenter, filer og tidligere
          analyser henger fortsatt sammen. Tomt felt gir banken nøkkelen som navn igjen.
        </div>
        {renameErr && <div style={{ fontSize: 12, color: C.danger, marginTop: 10 }}>{renameErr}</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 18 }}>
          <button type="submit" disabled={renameBusy} style={btn.primary}>
            {renameBusy ? <>Lagrer<LoadingDots /></> : 'Lagre'}
          </button>
          <button type="button" onClick={() => setRenameOpen(false)} disabled={renameBusy} style={btn.ghost}>Avbryt</button>
        </div>
      </form>
    </Modal>
  )
}
