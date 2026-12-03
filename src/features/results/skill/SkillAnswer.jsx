import { useMemo } from 'react'
import { splitArtifact } from '../../../lib/artifact.js'
import { HtmlArtifact } from './HtmlArtifact.jsx'
import { MarkdownText } from './MarkdownText.jsx'

// A skill's answer: Markdown, with an HTML page in it shown as a running artifact.
export function SkillAnswer({ text, sources, onCite }) {
  const art = useMemo(() => splitArtifact(text), [text])
  if (!art) return <MarkdownText text={text} onCite={onCite} />
  return <>
    {art.before && <MarkdownText text={art.before} onCite={onCite} />}
    <HtmlArtifact html={art.html} sources={sources} />
    {art.after && <MarkdownText text={art.after} onCite={onCite} />}
  </>
}
