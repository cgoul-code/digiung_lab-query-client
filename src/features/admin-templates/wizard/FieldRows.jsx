import { ANCHOR } from '../../../content/templateWizard.js'
import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { uniqueKey } from '../../../lib/keys.js'
import { btn, inp } from '../../../theme/styles.js'
import { C } from '../../../theme/theme.js'
import { TonePicker } from './TonePicker.jsx'

// The fields that make up the JSON. A field per document, per finding and
// across findings are edited the same way; only a finding's fields are drawn
// with a stripe, so only they are offered a colour.
//
// `anchor` names what the fields are shown around — the findings, or the lists
// per document. It sits in the list as a row of its own: a field above it is
// shown before, a field below it after, so the order in the dialog is the order
// on screen. Position is stored as each field's `lead`.
export function FieldRows({ rows, onChange, addLabel = '+ Legg til felt', anchor, itemName = 'Felt', tone = false, taken = [] }) {
  const list = anchor
    ? [...rows.filter(r => r.lead), ANCHOR, ...rows.filter(r => !r.lead)]
    : rows
  const commit = (next) => {
    if (!anchor) { onChange(next); return }
    const at = next.indexOf(ANCHOR)
    onChange(next.filter(r => r !== ANCHOR).map((r, i) => ({ ...r, lead: i < at })))
  }
  const set = (i, patch) => commit(list.map((r, j) => j === i ? { ...r, ...patch } : r))
  const move = (i, d) => {
    const j = i + d
    if (j < 0 || j >= list.length) return
    const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; commit(next)
  }
  // On a phone each field is a little block instead of a table row: the
  // heading with its buttons, then the content, then the colour.
  const narrow = useNarrow()
  // Numbered among the fields, so the anchor row doesn't shift the count.
  const numberOf = (i) => list.slice(0, i).filter(r => r !== ANCHOR).length + 1

  const head = {
    fontSize: 11, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase',
    color: C.textFaint, paddingBottom: 2,
  }
  const mini = {
    border: `1px solid ${C.border}`, background: C.surface, color: C.textMute,
    borderRadius: 6, width: narrow ? 36 : 24, height: narrow ? 36 : 24, cursor: 'pointer', fontSize: 12, lineHeight: 1, padding: 0,
  }
  const fullRow = narrow ? { gridColumn: '1 / -1' } : null
  // The last column holds the buttons and is fixed, so no row can push the
  // others out of line. Narrow screens scroll the table rather than crush it.
  const columns = narrow ? 'minmax(0, 1fr) auto' : [
    'minmax(140px, 1.1fr)',
    'minmax(200px, 2.2fr)',
    tone ? 'minmax(150px, auto)' : null,
    '84px',
  ].filter(Boolean).join(' ')

  // Every name the answer already uses: this list's own, plus the list it
  // shares the answer object with.
  const keysInUse = (exceptRow) => new Set([
    ...taken,
    ...list.filter(r => r !== ANCHOR && r !== exceptRow).map(r => (r.key || '').trim()).filter(Boolean),
  ])

  return (
    <div>
      <div style={{ overflowX: 'auto' }}>
        <div style={{
          display: 'grid', gridTemplateColumns: columns, gap: narrow ? '6px 8px' : '8px 8px',
          alignItems: 'start', minWidth: narrow ? 0 : tone ? 620 : 470,
        }}>
          {!narrow && <>
            <div style={head}>Overskrift i analysen</div>
            <div style={head}>Hva feltet skal inneholde</div>
            {tone && <div style={head}>Strekfarge</div>}
            <div />
          </>}

          {list.map((row, i) => row === ANCHOR ? (
            // Not a field: the list these fields are shown around.
            <div key={i} style={{ display: 'contents' }}>
              <div style={{
                gridColumn: '1 / -2', padding: '7px 10px', borderRadius: 8,
                border: `1px dashed ${C.border}`, background: C.bg,
                fontSize: 12, color: C.textMute, lineHeight: 1.5,
              }}>
                <span style={{ fontWeight: 600, color: C.text }}>{anchor.label}</span>
                {' — felt over vises før, felt under vises etter'}
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button onClick={() => move(i, -1)} title="Flytt opp" style={mini}>↑</button>
                <button onClick={() => move(i, 1)} title="Flytt ned" style={mini}>↓</button>
              </div>
            </div>
          ) : (() => {
            const buttons = (
              <div style={{ display: 'flex', gap: 4 }}>
                <button onClick={() => move(i, -1)} title="Flytt opp" style={mini}>↑</button>
                <button onClick={() => move(i, 1)} title="Flytt ned" style={mini}>↓</button>
                <button onClick={() => commit(list.filter((_, j) => j !== i))} title="Fjern"
                  style={{ ...mini, color: C.danger }}>×</button>
              </div>
            )
            return (
            <div key={i} style={{ display: 'contents' }}>
              <input value={row.label}
                onChange={e => {
                  const label = e.target.value
                  // A field that already has a JSON name keeps it: renaming a
                  // heading must not rename what a saved template asks for, or
                  // an analysis already run no longer matches its own template.
                  set(i, row.keyTouched
                    ? { label }
                    : { label, key: uniqueKey(label, keysInUse(row)) })
                }}
                placeholder="Kildefunn"
                title={row.key ? `Svarer under «${row.key}» i JSON-en` : undefined}
                aria-label={`Overskrift for ${itemName.toLowerCase()} ${numberOf(i)}`}
                style={{ ...inp.text, fontWeight: 600, ...(narrow && i > 0 ? { marginTop: 10 } : null) }} />
              {narrow && <div style={i > 0 ? { marginTop: 10 } : null}>{buttons}</div>}
              <input value={row.beskrivelse || ''}
                onChange={e => set(i, { beskrivelse: e.target.value })}
                placeholder="Dette er teksten modellen får se"
                aria-label={`Innhold i ${itemName.toLowerCase()} ${numberOf(i)}`}
                style={{ ...inp.text, ...fullRow }} />
              {tone && (
                <div style={{ paddingTop: narrow ? 0 : 7, ...fullRow }}>
                  <TonePicker value={row.tone} onChange={v => set(i, { tone: v })} showLabel={false} />
                </div>
              )}
              {!narrow && buttons}
            </div>
            )
          })())}
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <button onClick={() => commit([...list, { key: '', label: '', beskrivelse: '' }])} style={btn.ghost}>
          {addLabel}
        </button>
      </div>
    </div>
  )
}
