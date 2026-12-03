import { useBankName, useDocHref } from '../../../app/contexts.js'
import { DismissResult } from '../../../components/DismissResult.jsx'
import { PlusIcon } from '../../../components/icons.jsx'
import { Tag } from '../../../components/Tag.jsx'
import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { mdSlug } from '../../../lib/format.js'
import { skillSessionToMarkdown } from '../../../lib/markdownExport.js'
import { tapTarget, ui } from '../../../theme/styles.js'
import { C, card, metaLabel } from '../../../theme/theme.js'
import { AppliedFilterTags } from './AppliedFilterTags.jsx'
import { MdExportButtons } from './MdExportButtons.jsx'
import { SkillTurn } from './SkillTurn.jsx'

// A samtale with a skill: every turn, newest first, so the latest answer is at
// the top under the question field. «Ny samtale» starts over; this one stays
// in the logg. (The Markdown export keeps the order it was asked in.)
export function SkillSessionCard({ data, onDismiss, onNewSession, active }) {
  const narrow = useNarrow()
  const bankName = useBankName()
  const docHref = useDocHref()
  const turns = data.turns || []
  const busy = turns.some(t => t._loading)
  const canExport = !busy && turns.some(t => !t._error && t.answer)
  return (
    <div style={{ ...card, padding: narrow ? '1rem' : '1.25rem 1.5rem', marginBottom: '0.875rem', borderColor: active ? C.accentSoft : undefined }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <span style={{ ...metaLabel }}>Samtale</span>
        <Tag tone="accent">{data.skill_label || data.skill}</Tag>
        {data.index_name && <Tag tone="neutral">{bankName(data.index_name)}</Tag>}
        <span style={{ fontSize: 12, color: C.textMute }}>
          {turns.length} spørsmål{active ? ' · pågår' : ' · avsluttet'}
        </span>
        {!busy && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {canExport && <MdExportButtons what="samtalen"
              makeText={() => skillSessionToMarkdown(data, { bankName, docHref })}
              filename={() => `${data.skill || 'skill'}-samtale-${mdSlug(turns[0]?.question)}.md`} />}
            {onNewSession && <button onClick={onNewSession} title="Avslutt denne samtalen og start en ny — denne ligger fortsatt i samtaleloggen"
              style={{ ...ui.smallBtn, display: 'inline-flex', alignItems: 'center', gap: 5, ...tapTarget(narrow) }}><PlusIcon size={14} />Ny samtale</button>}
            <DismissResult onDismiss={onDismiss} />
          </div>
        )}
      </div>
      <AppliedFilterTags filters={data.filters} />
      {turns.map((t, i) => ({ t, no: i + 1 })).reverse().map(({ t, no }, i) => (
        <div key={t._id ?? no} style={{
          borderTop: i ? `1px solid ${C.border}` : 'none', paddingTop: i ? 16 : 0, marginTop: i ? 16 : 0,
        }}>
          <div style={{ fontSize: 11, color: C.textFaint, marginBottom: 4, fontWeight: 600 }}>Spørsmål {no}</div>
          <SkillTurn data={t} inThread />
        </div>
      ))}
    </div>
  )
}
