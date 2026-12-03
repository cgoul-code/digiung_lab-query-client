import { useId, useState } from 'react'
import { useDocHref } from '../../../app/contexts.js'
import { ExternalIcon } from '../../../components/icons.jsx'
import { Locator } from '../../../components/Locator.jsx'
import { Tag } from '../../../components/Tag.jsx'
import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { pageLocator } from '../../../lib/format.js'
import { safeHref } from '../../../lib/url.js'
import { C } from '../../../theme/theme.js'

export function SourceItem({ src, id }) {
  const [open, setOpen] = useState(false)
  const narrow = useNarrow()
  const excerptId = useId()
  const docHref = useDocHref()
  // Web sources get a passage deep link; fall back to the source, then to the
  // stored document itself.
  const url = safeHref(src.deep_link) || docHref(src)
  const reportName = src.tittel || src.filename || 'unknown'
  return (
    <div id={id} style={{ borderTop: `1px solid ${C.border}`, paddingTop: 10, marginTop: 10, scrollMarginTop: 80 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        {src.n != null && <span style={{ fontSize: 12, fontWeight: 700, color: C.accent }}>[{src.n}]</span>}
        {url
          ? <a href={url} target="_blank" rel="noopener noreferrer"
               style={{ color: C.accent, textDecoration: 'underline', fontWeight: 500, fontSize: 13, wordBreak: 'break-word',
                        display: 'inline-flex', alignItems: 'center', gap: 5, ...(narrow ? { minHeight: 36 } : null) }}>
              {reportName}<ExternalIcon size={13} />
            </a>
          : <span style={{ color: C.text, fontWeight: 600, fontSize: 13, wordBreak: 'break-word' }}>{reportName}</span>}
        {pageLocator(src.filename, src.page_number, { short: true }) &&
          <Locator>{pageLocator(src.filename, src.page_number, { short: true })}</Locator>}
        {typeof src.score === 'number' && <Tag tone="success">score {src.score.toFixed(2)}</Tag>}
        {src.segment && <Tag tone="neutral">{src.segment}</Tag>}
        {src.publisert_av && <Tag tone="neutral">{src.publisert_av}</Tag>}
      </div>
      {src.tittel && src.filename && src.filename !== src.tittel && (
        <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 4, wordBreak: 'break-all' }}>{src.filename}</div>
      )}
      {src.excerpt && <>
        <button type="button" aria-expanded={open} aria-controls={excerptId} onClick={() => setOpen(p => !p)} style={{
          fontSize: 12, color: C.accent, cursor: 'pointer', fontWeight: 500,
          border: 'none', background: 'transparent', padding: 0, fontFamily: 'inherit', borderRadius: 4,
          ...(narrow ? { minHeight: 44, fontSize: 13 } : null),
        }}>
          {open ? 'Skjul utdrag' : 'Vis utdrag'}
        </button>
        {open && <div id={excerptId} style={{ fontSize: 13, color: C.text, lineHeight: 1.65, marginTop: 6, padding: '10px 14px', background: C.bg, borderRadius: 8, whiteSpace: 'pre-wrap', border: `1px solid ${C.border}` }}>{src.excerpt}</div>}
      </>}
    </div>
  )
}
