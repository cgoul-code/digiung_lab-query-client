import { useDocHref } from '../../../app/contexts.js'
import { ExternalIcon } from '../../../components/icons.jsx'
import { Tag } from '../../../components/Tag.jsx'

export function SourceTags({ sources }) {
  const docHref = useDocHref()
  if (!sources?.length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 6 }}>
      {sources.map((s, i) => {
        const isObj = s && typeof s === 'object'
        const tittel = isObj ? (s.tittel || '') : String(s)
        const pages  = isObj ? (s.pages || []) : []
        const url    = docHref(s)
        const label  = tittel + (pages.length ? ` (s. ${pages.join(', ')})` : '')
        const tag    = <Tag tone="neutral">{label}{url ? <ExternalIcon size={12} /> : null}</Tag>
        return url
          ? <a key={i} href={url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>{tag}</a>
          : <span key={i}>{tag}</span>
      })}
    </div>
  )
}
