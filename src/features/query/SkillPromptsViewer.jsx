import { AutoTextarea } from '../../components/AutoTextarea.jsx'
import { Tag } from '../../components/Tag.jsx'
import { C, metaLabel } from '../../theme/theme.js'

// Read-only view of what the active skill is instructed to do: its own
// instruction, and the text the server always adds after it. Editing lives in
// «Administrer skills», as PromptsViewer leaves editing to its own panel.
export function SkillPromptsViewer({ skill }) {
  const fields = [
    { key: 'prompt', label: 'Skillens instruksjon', fixed: false },
    { key: 'fixed', label: 'Fast tillegg fra serveren', fixed: true },
  ].filter(f => (skill?.[f.key] || '').trim())

  if (!fields.length) {
    return (
      <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6 }}>
        Serveren viser ikke instruksjonene for denne skillen.
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {fields.map(({ key, label, fixed }) => (
        <div key={key}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
            <span style={{ ...metaLabel }}>{label}</span>
            {fixed && <Tag tone="neutral">FAST</Tag>}
          </div>
          <AutoTextarea
            value={skill[key]}
            readOnly
            aria-label={label}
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
        Skillens instruksjon endres i «Administrer skills» — åpne panelet fra
        ⚙ Innstillinger. Tillegget merket FAST legger serveren alltid til etter
        instruksjonen, og det kan ikke endres.
      </div>
    </div>
  )
}
