import { btn, lockedWhile } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// The bank picker and the bank's own actions: rename, new, delete.
export function BankToolbar({ creatingIndex, runningJob, indexName, selectIndex, indexes, bankName, entries, setRenameOpen, setRenameValue, setRenameErr, setCreatingIndex, setCreateErr, setNewIndexName, setDeleteOpen, setDeleteName, setDeleteErr }) {
  return (
    <>
      {!creatingIndex && (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16, ...lockedWhile(!!runningJob) }} inert={!!runningJob || undefined} aria-disabled={!!runningJob || undefined}>
        <label htmlFor="admin-index" style={{ fontSize: 13, color: C.textMute }}>Dokumentbank:</label>
        <select
          id="admin-index"
          value={indexName || ''}
          onChange={e => selectIndex(e.target.value)}
          disabled={!indexes?.length}
          style={{
            padding: '6px 10px', fontSize: 13, fontFamily: 'inherit', fontWeight: 600,
            border: `1px solid ${C.border}`, borderRadius: 8,
            background: C.surface, color: C.text, cursor: 'pointer', maxWidth: 320,
          }}>
          {!indexName && <option value="">—</option>}
          {(indexes || []).map(n => <option key={n} value={n}>{bankName(n)}</option>)}
        </select>
        <span style={{ fontSize: 13, color: C.textFaint }}>
          {entries == null ? '' : `${entries.length} oppføringer`}
        </span>
        <button
          onClick={() => { setRenameOpen(true); setRenameValue(bankName(indexName)); setRenameErr('') }}
          disabled={!indexName}
          title={indexName ? 'Endre navnet dokumentbanken vises med' : 'Ingen dokumentbank valgt'}
          style={{ ...btn.ghost, ...(indexName ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          Gi nytt navn
        </button>
        <button onClick={() => { setCreatingIndex(true); setCreateErr(''); setNewIndexName('') }} style={btn.ghost}>+ Ny dokumentbank</button>
        <button
          onClick={() => { setDeleteOpen(true); setDeleteName(''); setDeleteErr('') }}
          disabled={!indexName}
          title={indexName ? `Slett «${bankName(indexName)}» permanent` : 'Ingen dokumentbank valgt'}
          style={{ ...btn.danger, ...(indexName ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
          Slett dokumentbank
        </button>
      </div>
      )}
    </>
  )
}
