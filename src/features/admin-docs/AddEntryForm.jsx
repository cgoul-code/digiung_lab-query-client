import { useState } from 'react'
import { classifyPick } from '../../lib/files.js'
import { btn } from '../../theme/styles.js'
import { C, card } from '../../theme/theme.js'
import { BulkAddPanel } from './BulkAddPanel.jsx'

export function AddEntryForm({ server, indexName, entries, initialFiles, onImported, onClose, onBusyChange }) {
  // The picker runs before the form opens, so the form only has to act on it.
  const [pick] = useState(() => classifyPick(initialFiles))

  return (
    <div style={{ ...card, padding: '1.25rem 1.5rem', marginBottom: 14, background: C.surface }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: C.text }}>Legg til dokument(er)</div>
        <button onClick={onClose} style={btn.ghost}>Lukk</button>
      </div>

      {pick.err && <div style={{ fontSize: 12, color: C.danger, marginBottom: 10 }}>{pick.err}</div>}

      {pick.files.length > 0 && (
        <BulkAddPanel
          server={server}
          indexName={indexName}
          entries={entries}
          files={pick.files}
          scanned={pick.scanned}
          unsupported={pick.unsupported}
          onImported={onImported}
          onClose={onClose}
          onBusyChange={onBusyChange}
        />
      )}
    </div>
  )
}
