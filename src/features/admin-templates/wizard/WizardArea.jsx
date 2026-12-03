import { AutoTextarea } from '../../../components/AutoTextarea.jsx'
import { C } from '../../../theme/theme.js'

export function WizardArea({ value, onChange, placeholder, minHeight = 70 }) {
  return (
    <AutoTextarea
      value={value} onChange={onChange} placeholder={placeholder} spellCheck={false}
      style={{
        width: '100%', boxSizing: 'border-box', resize: 'none', overflow: 'hidden',
        minHeight, padding: '8px 12px', borderRadius: 8, fontSize: 12.5,
        background: C.surface, color: C.text, border: `1px solid ${C.border}`,
        lineHeight: 1.6, outline: 'none', fontFamily: 'inherit',
      }} />
  )
}
