import { useId, useState } from 'react'
import { LoadingDots } from '../../../components/LoadingDots.jsx'
import { SectionToggle } from '../../../components/SectionToggle.jsx'
import { C, metaLabel } from '../../../theme/theme.js'
import { SourceItem } from '../sources/SourceItem.jsx'
import { SkillAnswer } from './SkillAnswer.jsx'

// One question and its answer. In a samtale the sources fold away so the
// thread stays readable; a [n] in the answer opens them.
export function SkillTurn({ data, inThread = false }) {
  const [sourcesOpen, setSourcesOpen] = useState(!inThread)
  const sourcesId = useId()
  const sources = data.sources || []
  const isLoading = data._loading
  const anchor = (n) => `skill-${data._id}-src-${n}`
  const cite = (n) => {
    setSourcesOpen(true)
    requestAnimationFrame(() => {
      const el = document.getElementById(anchor(n))
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      el.animate?.([{ background: C.accentBg }, { background: 'transparent' }], { duration: 1600 })
    })
  }
  const rewritten = inThread && data.search_query && data.search_query.trim() !== String(data.question || '').trim()
  return <>
    <div style={{ fontSize: inThread ? 16 : 17, fontWeight: 600, color: C.text, marginBottom: rewritten ? 4 : 10, lineHeight: 1.4 }}>{data.question}</div>
    {rewritten && (
      <div style={{ fontSize: 12, color: C.textFaint, marginBottom: 10 }} title="Oppfølgingsspørsmålet er skrevet om ut fra samtalen før søket">
        Søkte etter: «{data.search_query}»
      </div>
    )}
    {isLoading ? (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 0', color: C.textMute, fontSize: 14 }}>
        <LoadingDots /> Søker i dokumentbanken og skriver svar…
      </div>
    ) : data._error ? (
      <div style={{ fontSize: 14, color: C.danger }}>{data._error === true ? 'Søket feilet.' : data._error}</div>
    ) : (
      <div style={{ marginBottom: sources.length ? '1rem' : 0 }}>
        <SkillAnswer text={data.answer} sources={sources} onCite={cite} />
      </div>
    )}
    {!isLoading && sources.length > 0 && <>
      {inThread
        ? <SectionToggle open={sourcesOpen} onToggle={() => setSourcesOpen(p => !p)} label={`Kilder (${sources.length})`} controls={sourcesId} />
        : <div style={{ ...metaLabel, marginBottom: 8 }}>Kilder ({sources.length})</div>}
      {sourcesOpen && (
        <div id={sourcesId}>
          {sources.map((src, i) => <SourceItem key={i} src={src} id={anchor(src.n ?? i + 1)} />)}
        </div>
      )}
    </>}
  </>
}
