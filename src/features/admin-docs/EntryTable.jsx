import { ListLoading } from '../../components/ListLoading.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { LIST_FILTERS, NO_LIST_FILTER, SOURCE_KINDS } from '../../content/fields.js'
import { entryKey } from '../../lib/keys.js'
import { useCompact, useNarrow } from '../../hooks/useMediaQuery.js'
import { BLANK_VALUE } from '../../lib/listFilter.js'
import { C, card } from '../../theme/theme.js'
import { AdminEntryRow } from './AdminEntryRow.jsx'
import { LIST_COLUMNS } from './listLayout.js'

// The document list: a filter in every column heading, then a row per document.
// Below 1024 px (phones and tablets) there are no columns, which got too narrow
// to read: the filters sit above a list of cards (AdminEntryRow).
export function EntryTable({ listFilter, setListFilter, entries, filterValues, listLoading, shownEntries, server, indexName, handleSaved, handleDeleted, load, editingKey, setEditingKey, categories, unbuiltKeys }) {
  const narrow = useNarrow()
  const cards = useCompact()
  return (
    <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
      <div role={cards ? 'group' : undefined} aria-label={cards ? 'Filtrer listen' : undefined}
        style={{ padding: narrow ? '10px 12px' : '10px 14px', background: C.bg, borderBottom: `1px solid ${C.border}`,
        display: 'grid', gridTemplateColumns: cards ? 'repeat(auto-fill, minmax(140px, 1fr))' : LIST_COLUMNS,
        gap: cards ? '8px 10px' : 12, fontSize: 12, color: C.textMute, fontWeight: 500 }}>
        {LIST_FILTERS.map(f => {
          const on = !!listFilter[f.key]
          const set = e => setListFilter(prev => ({ ...prev, [f.key]: e.target.value }))
          // The heading is uppercase with letter-spacing; the control
          // inside it opts out, or the values become hard to read.
          const control = {
            width: '100%', marginTop: 5, padding: narrow ? '6px 8px' : '3px 4px', boxSizing: 'border-box',
            minHeight: narrow ? 40 : undefined,
            fontSize: 11.5, fontFamily: 'inherit', fontWeight: 500,
            textTransform: 'none', letterSpacing: 0,
            border: `1px solid ${on ? C.accent : C.border}`,
            borderRadius: 6, background: C.surface,
            color: on ? C.accent : C.text,
          }
          return (
            <div key={f.key}>
              <div>{f.label}</div>
              {f.kind === 'text' ? (
                <input
                  type="search"
                  value={listFilter[f.key]}
                  onChange={set}
                  disabled={!entries?.length}
                  placeholder="Søk…"
                  aria-label={`Søk i ${f.label.toLowerCase()}`}
                  title={`Vis bare dokumenter med dette i ${f.label.toLowerCase()}`}
                  style={control}
                />
              ) : (
                <select
                  value={listFilter[f.key]}
                  onChange={set}
                  disabled={!entries?.length}
                  aria-label={`Filtrer på ${f.label.toLowerCase()}`}
                  title={`Filtrer listen på ${f.label.toLowerCase()}`}
                  style={{ ...control, cursor: entries?.length ? 'pointer' : 'not-allowed' }}>
                  <option value="">Alle</option>
                  {f.kind === 'source'
                    ? SOURCE_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)
                    : filterValues[f.key].values.map(v => <option key={v} value={v}>{v}</option>)}
                  {f.kind === 'value' && filterValues[f.key].blanks && (
                    <option value={BLANK_VALUE}>(ikke satt)</option>
                  )}
                </select>
              )}
            </div>
          )
        })}
        {!cards && <div style={{ textAlign: 'right' }}>Handling</div>}
      </div>
      {listLoading && entries != null && (
        <div style={{
          padding: '8px 14px', borderBottom: `1px solid ${C.border}`,
          background: C.accentBg, fontSize: 12.5, color: C.accent, fontWeight: 500,
          display: 'flex', alignItems: 'center',
        }}>
          Oppdaterer listen<LoadingDots />
        </div>
      )}
      {entries == null ? (
        <ListLoading />
      ) : entries.length === 0 ? (
        <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: C.textFaint }}>Ingen oppføringer ennå.</div>
      ) : shownEntries.length === 0 ? (
        <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: 13, color: C.textFaint }}>
          Ingen dokumenter passer filteret.{' '}
          <button onClick={() => setListFilter(NO_LIST_FILTER)} style={{
            background: 'none', border: 'none', padding: 0, cursor: 'pointer',
            color: C.accent, fontSize: 13, fontFamily: 'inherit', textDecoration: 'underline',
          }}>Nullstill filteret</button>
        </div>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <tbody>
            {shownEntries.map((entry, i) => (
              <AdminEntryRow key={entryKey(entry) || i}
                entry={entry} server={server} indexName={indexName}
                onSaved={handleSaved} onDeleted={handleDeleted} onChanged={load}
                editingKey={editingKey} setEditingKey={setEditingKey}
                categories={categories}
                unbuilt={unbuiltKeys.has(entryKey(entry))} />
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
