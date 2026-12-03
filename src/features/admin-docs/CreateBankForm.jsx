import { btn } from '../../theme/styles.js'
import { C, card } from '../../theme/theme.js'
import { QueryTypePicker } from './QueryTypePicker.jsx'
import { ReportPicker } from './ReportPicker.jsx'

// The «Ny dokumentbank» form: name, templates, and reports to start with.
export function CreateBankForm({ creatingIndex, submitNewIndex, newIndexName, setNewIndexName, createBusy, selectedQTs, setSelectedQTs, allReports, selectedKeys, reportSearch, setReportSearch, setSelectedKeys, createErr, materializeStatus, setCreatingIndex, setMaterializeStatus }) {
  return (
    <>
      {creatingIndex && (
        <form onSubmit={submitNewIndex} style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 8 }}>Ny dokumentbank</div>
          <div style={{ fontSize: 12, color: C.textMute, marginBottom: 10 }}>
            Gi dokumentbanken et navn, velg hvilke analyser den skal tilby, og eventuelt
            rapporter den skal inneholde fra eksisterende rapporter. Bygg den med «Oppdater dokumentbanken» etterpå.
          </div>
          <input
            autoFocus
            value={newIndexName}
            onChange={(e) => setNewIndexName(e.target.value)}
            placeholder="f.eks. Helsenorge-artikler"
            disabled={createBusy}
            style={{
              width: '100%', padding: '8px 10px', fontSize: 13, fontFamily: 'inherit',
              border: `1px solid ${C.border}`, borderRadius: 6, background: C.surface, color: C.text,
              marginBottom: 12,
            }}
          />

          {/* Pick which analysetyper this index should expose */}
          <QueryTypePicker
            selected={selectedQTs}
            onToggle={(key) => setSelectedQTs(prev => {
              const next = new Set(prev)
              if (next.has(key)) next.delete(key); else next.add(key)
              return next
            })}
          />

          {/* Pick existing reports to seed the index with */}
          <ReportPicker
            reports={allReports}
            selected={selectedKeys}
            search={reportSearch}
            onSearch={setReportSearch}
            onToggle={(key) => setSelectedKeys(prev => {
              const next = new Set(prev)
              if (next.has(key)) next.delete(key); else next.add(key)
              return next
            })}
            onSelectAll={(keys) => setSelectedKeys(new Set(keys))}
            onClear={() => setSelectedKeys(new Set())}
          />

          {createErr && <div style={{ fontSize: 12, color: C.danger, margin: '8px 0' }}>{createErr}</div>}
          {materializeStatus && <div style={{ fontSize: 12, color: C.textMute, margin: '8px 0' }}>{materializeStatus}</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            <button type="submit" disabled={createBusy} style={btn.primary}>
              {createBusy ? (materializeStatus ? 'Laster ned kilder…' : 'Oppretter…') : (selectedKeys.size ? `Opprett med ${selectedKeys.size} rapport(er)` : 'Opprett')}
            </button>
            <button type="button" onClick={() => { setCreatingIndex(false); setMaterializeStatus('') }} disabled={createBusy} style={btn.ghost}>
              {(!createBusy && (materializeStatus || createErr)) ? 'Lukk' : 'Avbryt'}
            </button>
          </div>
        </form>
      )}
    </>
  )
}
