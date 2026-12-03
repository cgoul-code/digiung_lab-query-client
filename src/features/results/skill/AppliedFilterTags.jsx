import { Tag } from '../../../components/Tag.jsx'
import { FILTER_FIELDS } from '../../../content/fields.js'

export function AppliedFilterTags({ filters }) {
  if (!Object.keys(filters || {}).length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
      {Object.entries(filters).map(([k, v]) => (
        <Tag key={k} tone="neutral">{FILTER_FIELDS.find(f => f.key === k)?.label ?? k}: {Array.isArray(v) ? v.join(', ') : v}</Tag>
      ))}
    </div>
  )
}
