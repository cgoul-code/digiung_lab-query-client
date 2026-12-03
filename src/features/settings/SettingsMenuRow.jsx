import { C } from '../../theme/theme.js'

export function SettingsMenuRow({ title, description, onClick }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left',
      padding: '12px 14px', borderRadius: 10, cursor: 'pointer',
      border: `1px solid ${C.border}`, background: C.surface, fontFamily: 'inherit',
    }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: C.text }}>{title}</span>
        <span style={{ display: 'block', fontSize: 12, color: C.textMute, lineHeight: 1.5, marginTop: 2 }}>
          {description}
        </span>
      </span>
      <span aria-hidden="true" style={{ fontSize: 16, color: C.textFaint }}>›</span>
    </button>
  )
}
