import { useState } from 'react'
import { DownloadIcon } from '../../../components/icons.jsx'
import { downloadText } from '../../../lib/download.js'
import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { tapTarget, ui } from '../../../theme/styles.js'

// Copy / download a piece of Markdown — the same text either way.
export function MdExportButtons({ makeText, filename, what = 'svaret' }) {
  const [copied, setCopied] = useState(false)
  const narrow = useNarrow()
  const download = () => downloadText(filename(), makeText())
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(makeText())
      setCopied(true); setTimeout(() => setCopied(false), 1800)
    } catch { download() }
  }
  return <>
    <button onClick={copy} style={{ ...ui.smallBtn, ...tapTarget(narrow) }} title={`Kopier ${what} som Markdown — lim inn i Teams`}>
      {copied ? 'Kopiert ✓' : 'Kopier'}
    </button>
    <button onClick={download} style={{ ...ui.smallBtn, display: 'inline-flex', alignItems: 'center', gap: 5, ...tapTarget(narrow) }}
      title={`Last ned ${what} som Markdown-fil`}><DownloadIcon size={14} />.md</button>
  </>
}
