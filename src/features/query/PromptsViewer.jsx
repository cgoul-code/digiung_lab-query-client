import { AutoTextarea } from '../../components/AutoTextarea.jsx'
import { Tag } from '../../components/Tag.jsx'
import { PROMPT_FIELDS } from '../../content/fields.js'
import { C, metaLabel } from '../../theme/theme.js'

// Body only — the toggle lives in the toolbar next to Filtre and Analysedybde,
// so editing the instructions is its own choice rather than something buried
// under a settings drawer.
// Read-only view of what the selected analysetype is instructed to do.
// Editing lives in «Administrer analysemaler» — one editing surface for one set
// of fields, so a saved change can't leave a second view showing stale text.
export function PromptsViewer({ queryType, defs }) {
  const cfg = defs?.[queryType]
  if (!cfg) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {PROMPT_FIELDS.map(({ key, label, hint, editable }) => (
        <div key={key}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
            <span style={{ ...metaLabel }}>{label}</span>
            {!editable && <Tag tone="neutral">FAST</Tag>}
          </div>
          {hint && <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 5 }}>{hint}</div>}
          <AutoTextarea
            value={cfg[key] || ''}
            readOnly
            spellCheck={false}
            style={{
              // Height is managed, so a manual resize would only clip text.
              width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
              padding: '8px 12px', borderRadius: 8, fontSize: 12,
              border: `1px solid ${C.border}`, fontFamily: 'monospace',
              lineHeight: 1.5, outline: 'none',
              background: C.bg, color: C.textMute, cursor: 'default',
            }}
          />
        </div>
      ))}
      <div style={{ fontSize: 11, color: C.textFaint, lineHeight: 1.6 }}>
        Instruksjonene endres i «Administrer analysemaler» — åpne panelet fra
        ⚙ Innstillinger. Malene merket FAST kan ikke endres noe sted;
        plassholderne i dem ({'{context}'}, {'{all_findings}'}) er det som gir
        analysen noe å lese.
      </div>
    </div>
  )
}
