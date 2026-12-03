import { useBankName, useDocHref } from '../../../app/contexts.js'
import { DismissResult } from '../../../components/DismissResult.jsx'
import { Tag } from '../../../components/Tag.jsx'
import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { mdSlug } from '../../../lib/format.js'
import { skillResultToMarkdown } from '../../../lib/markdownExport.js'
import { C, card, metaLabel } from '../../../theme/theme.js'
import { AppliedFilterTags } from './AppliedFilterTags.jsx'
import { MdExportButtons } from './MdExportButtons.jsx'
import { SkillTurn } from './SkillTurn.jsx'

export function SkillResultCard({ data, onDismiss }) {
  const narrow = useNarrow()
  const bankName = useBankName()
  const docHref = useDocHref()
  const isLoading = data._loading
  const canExport = !isLoading && !data._error && data.answer
  return (
    <div style={{ ...card, padding: narrow ? '1rem' : '1.25rem 1.5rem', marginBottom: '0.875rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <span style={{ ...metaLabel }}>Skill</span>
        <Tag tone="accent">{data.skill_label || data.skill}</Tag>
        {data.index_name && <Tag tone="neutral">{bankName(data.index_name)}</Tag>}
        {isLoading && <span style={{ fontSize: 12, color: C.accent, fontWeight: 500 }}>søker…</span>}
        {!isLoading && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            {canExport && <MdExportButtons
              makeText={() => skillResultToMarkdown(data, { bankName, docHref })}
              filename={() => `${data.skill || 'skill'}-${mdSlug(data.question)}.md`} />}
            <DismissResult onDismiss={onDismiss} />
          </div>
        )}
      </div>
      <AppliedFilterTags filters={data.filters} />
      <SkillTurn data={data} />
    </div>
  )
}
