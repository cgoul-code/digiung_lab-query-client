import { NO_LIST_FILTER } from '../../content/fields.js'
import { downloadEntriesCsv } from '../../lib/csv.js'
import { btn } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// Under the document list: how much of it is shown, and the CSV export.
export function EntryListFooter({ filterActive, shownEntries, entries, shownPages, setListFilter, indexName }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 10, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12.5, color: C.textMute }}>
          {filterActive
            ? `Viser ${shownEntries.length} av ${entries?.length ?? 0} dokumenter`
            : `${shownEntries.length} ${shownEntries.length === 1 ? 'dokument' : 'dokumenter'}`}
          {shownPages.sum > 0 && (
            ` · anslagsvis ${shownPages.sum.toLocaleString('nb-NO')} sider`
          )}
          {shownPages.unknown > 0 && shownEntries.length > 0 && (
            shownPages.sum > 0
              ? ` (uten sidetall: ${shownPages.unknown})`
              : ' · sidetall kommer når dokumentbanken er bygget'
          )}
        </span>
        {filterActive && (
          <button onClick={() => setListFilter(NO_LIST_FILTER)} style={btn.ghost}>Nullstill filter</button>
        )}
      </div>
      <button
        onClick={() => downloadEntriesCsv(shownEntries, indexName)}
        disabled={shownEntries.length === 0}
        title={filterActive
          ? `Last ned de ${shownEntries.length} dokumentene filteret viser, som CSV`
          : 'Last ned listen som CSV — klar for import som Teams-/Microsoft-liste'}
        style={{ ...btn.ghost, ...(shownEntries.length ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
        ⭳ Eksporter {filterActive ? 'utvalget' : 'listen'} til CSV
      </button>
    </div>
  )
}
