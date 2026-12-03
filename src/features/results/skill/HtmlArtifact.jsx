import { useEffect, useMemo, useRef, useState } from 'react'
import { useDocHref } from '../../../app/contexts.js'
import { DownloadIcon } from '../../../components/icons.jsx'
import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { artifactSrcDoc, withSources } from '../../../lib/artifact.js'
import { mdSlug } from '../../../lib/format.js'
import { tapTarget, ui } from '../../../theme/styles.js'
import { C } from '../../../theme/theme.js'

export function HtmlArtifact({ html, sources }) {
  const narrow = useNarrow()
  const [tab, setTab] = useState('view')
  const [height, setHeight] = useState(420)
  const [copied, setCopied] = useState(false)
  const frameRef = useRef(null)
  const docHref = useDocHref()
  // Forhåndsvisning, Kode, Kopier and the download all show the one page,
  // sources and all, so what you read is what you get.
  const page = useMemo(() => withSources(html, sources, docHref), [html, sources, docHref])
  const title = (page.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '').trim() || 'HTML-side'
  const srcDoc = useMemo(() => artifactSrcDoc(page), [page])

  useEffect(() => {
    const onMsg = (e) => {
      if (e.source !== frameRef.current?.contentWindow) return
      const h = e.data?.artifactHeight
      if (typeof h === 'number' && h > 0) setHeight(Math.min(Math.max(h, 160), 6000))
    }
    window.addEventListener('message', onMsg)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  const blobUrl = () => URL.createObjectURL(new Blob([page], { type: 'text/html;charset=utf-8' }))
  const download = () => {
    const url = blobUrl()
    const a = document.createElement('a')
    a.href = url; a.download = `${mdSlug(title) || 'side'}.html`
    document.body.appendChild(a); a.click(); a.remove()
    URL.revokeObjectURL(url)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(page)
      setCopied(true); setTimeout(() => setCopied(false), 1800)
    } catch { download() }
  }
  const tabBtn = (key, label) => (
    <button onClick={() => setTab(key)} aria-pressed={tab === key} style={{
      ...ui.smallBtn, ...tapTarget(narrow), background: tab === key ? C.accentBg : C.bg, color: tab === key ? C.accent : C.textMute,
      borderColor: tab === key ? C.accent : C.border, fontWeight: tab === key ? 600 : 500,
    }}>{label}</button>
  )

  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 10, overflow: 'hidden', margin: '4px 0 14px', background: C.surface }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', padding: '8px 10px', borderBottom: `1px solid ${C.border}`, background: C.bg }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: C.text, marginRight: 'auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
        {tabBtn('view', 'Forhåndsvisning')}
        {tabBtn('code', 'Kode')}
        <button onClick={copy} style={{ ...ui.smallBtn, ...tapTarget(narrow) }} title="Kopier HTML-koden">{copied ? 'Kopiert ✓' : 'Kopier kode'}</button>
        <button onClick={download} style={{ ...ui.smallBtn, display: 'inline-flex', alignItems: 'center', gap: 5, ...tapTarget(narrow) }}
          title="Last ned siden som HTML-fil — åpnes i nettleseren"><DownloadIcon size={14} />.html</button>
      </div>
      {tab === 'view' ? (
        <iframe ref={frameRef} title={title} sandbox="allow-scripts" srcDoc={srcDoc}
          style={{ display: 'block', width: '100%', height, border: 0, background: '#fff' }} />
      ) : (
        <pre style={{
          margin: 0, padding: '12px 14px', maxHeight: 520, overflow: 'auto', fontSize: 12, lineHeight: 1.55,
          background: C.surface, color: C.text, whiteSpace: 'pre', tabSize: 2,
        }}>{page}</pre>
      )}
    </div>
  )
}
