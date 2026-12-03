import { C } from '../../../theme/theme.js'
import { SourceTags } from '../sources/SourceTags.jsx'
import { LabeledList } from './LabeledList.jsx'
import { tintFor } from './tint.js'

export function StructuredItem({ item, fields }) {
  return (
    <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14, marginTop: 14 }}>
      <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 6, color: C.text }}>{item.label}</div>
      {item.beskrivelse && <div style={{ fontSize: 14, color: C.textMute, lineHeight: 1.65, marginBottom: 8 }}>{item.beskrivelse}</div>}
      {fields.map(f => (
        <LabeledList key={f.key} label={f.label} values={item[f.key]} tint={tintFor(f)} />
      ))}
      <SourceTags sources={item.sources} />
    </div>
  )
}
