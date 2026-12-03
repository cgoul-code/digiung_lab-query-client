import { Tag } from '../../components/Tag.jsx'
import { btn } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

export function ReportPicker({ reports, selected, search, onSearch, onToggle, onSelectAll, onClear }) {
  const q = search.trim().toLowerCase()
  const filtered = (reports || []).filter(r =>
    !q || (r.tittel || '').toLowerCase().includes(q) || (r.key || '').toLowerCase().includes(q))

  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg, marginBottom: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '8px 10px', borderBottom: `1px solid ${C.border}` }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: C.textMute }}>
          Rapporter{reports ? ` (${selected.size}/${reports.length} valgt)` : ''}
        </span>
        <input value={search} onChange={e => onSearch(e.target.value)} placeholder="Søk i rapporter…"
          style={{
            flex: '1 1 140px', minWidth: 0, padding: '5px 8px', fontSize: 12, fontFamily: 'inherit',
            border: `1px solid ${C.border}`, borderRadius: 6, background: C.surface, color: C.text,
          }} />
        <button type="button" onClick={() => onSelectAll(filtered.map(r => r.key))} style={btn.ghost}>Velg alle</button>
        <button type="button" onClick={onClear} style={btn.ghost}>Fjern alle</button>
      </div>
      <div style={{ maxHeight: 260, overflowY: 'auto', padding: 6 }}>
        {reports == null ? (
          <div style={{ fontSize: 12, color: C.textFaint, padding: '10px 6px' }}>Laster rapporter…</div>
        ) : filtered.length === 0 ? (
          <div style={{ fontSize: 12, color: C.textFaint, padding: '10px 6px' }}>
            {reports.length === 0 ? 'Ingen eksisterende rapporter ennå.' : 'Ingen treff.'}
          </div>
        ) : filtered.map(r => {
          const on = selected.has(r.key)
          return (
            <label key={r.key} style={{
              display: 'flex', alignItems: 'flex-start', gap: 8, padding: '6px 8px', borderRadius: 6,
              cursor: 'pointer', background: on ? C.accentBg : 'transparent',
            }}>
              <input type="checkbox" checked={on} onChange={() => onToggle(r.key)} style={{ marginTop: 2 }} />
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Tag tone={r.kind === 'url' ? 'accent' : 'neutral'}>{r.kind === 'url' ? 'URL' : 'FIL'}</Tag>
                  <span style={{ fontSize: 13, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.tittel || r.key}
                  </span>
                </span>
                <span style={{ fontSize: 11, color: C.textFaint }}>i: {(r.indexes || []).join(', ')}</span>
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
