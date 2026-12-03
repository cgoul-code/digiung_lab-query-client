import { useBankName } from '../../app/contexts.js'
import { DismissResult } from '../../components/DismissResult.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { Tag } from '../../components/Tag.jsx'
import { FILTER_FIELDS } from '../../content/fields.js'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { C, card, metaLabel } from '../../theme/theme.js'
import { SourceItem } from './sources/SourceItem.jsx'

export function QueryResultCard({ data, onDismiss }) {
  const narrow = useNarrow()
  const bankName = useBankName()
  const appliedFilters = data.filters || {}
  const sources = data.sources || []
  const isLoading = data._loading
  return (
    <div style={{ ...card, padding: narrow ? '1rem' : '1.25rem 1.5rem', marginBottom: '0.875rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span style={{ ...metaLabel }}>Dokumentsøk</span>
        {data.index_name && <Tag tone="accent">{bankName(data.index_name)}</Tag>}
        {isLoading && <span style={{ fontSize: 12, color: C.accent, fontWeight: 500 }}>søker…</span>}
        {!isLoading && <DismissResult onDismiss={onDismiss} />}
      </div>
      <div style={{ fontSize: 17, fontWeight: 600, color: C.text, marginBottom: 10, lineHeight: 1.4 }}>{data.question}</div>
      {Object.keys(appliedFilters).length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
          {Object.entries(appliedFilters).map(([k, v]) => (
            <Tag key={k} tone="neutral">{FILTER_FIELDS.find(f => f.key === k)?.label ?? k}: {Array.isArray(v) ? v.join(', ') : v}</Tag>
          ))}
        </div>
      )}
      {isLoading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 0', color: C.textMute, fontSize: 14 }}>
          <LoadingDots /> Søker gjennom dokumentene…
        </div>
      ) : (
        <div style={{ fontSize: 15, lineHeight: 1.75, whiteSpace: 'pre-wrap', marginBottom: sources.length ? '1.25rem' : 0, color: C.text }}>{data.answer}</div>
      )}
      {!isLoading && sources.length > 0 && <>
        <div style={{ ...metaLabel, marginBottom: 8 }}>Kilder ({sources.length})</div>
        {sources.map((src, i) => <SourceItem key={i} src={src} />)}
      </>}
    </div>
  )
}
