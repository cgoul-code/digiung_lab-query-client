import { PenIcon, SkillIcon } from '../../components/icons.jsx'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { C, metaLabel } from '../../theme/theme.js'

// The bank's skills, as tiles under the templates. Each has a pencil that
// opens it in the skills panel.
// Long descriptions stop after three lines on a phone, where two tiles share a row.
const tileWrap = { overflowWrap: 'break-word', hyphens: 'auto' }
const clamp3 = { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }

export function SkillTiles({ bankSkills, activeSkill, loading, setActiveSkill, openSkillEditor }) {
  const narrow = useNarrow()
  return (
    <>
      {bankSkills.length > 0 && (
        <>
          <div style={{ ...metaLabel, margin: '16px 0 8px' }}>Skills — raskt svar fra ett søk i hele banken</div>
          <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fit, minmax(200px, 1fr))', gap: narrow ? 8 : 12 }}>
            {bankSkills.map(s => {
              const active = activeSkill === s.key
              return (
                <div key={s.key} style={{ position: 'relative', display: 'flex' }}>
                  <button disabled={loading} onClick={() => setActiveSkill(s.key)} style={{
                    flex: 1, minWidth: 0,
                    padding: narrow ? '12px' : '16px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                    border: `1px dashed ${C.borderHi}`,
                    boxShadow: active ? `inset 0 0 0 1px ${C.accent}` : 'none',
                    background: active ? C.accentBg : C.surface, fontFamily: 'inherit',
                    transition: 'background-color .15s ease-out, box-shadow .15s ease-out',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: narrow ? 13.5 : 14, fontWeight: 500, color: C.text, marginBottom: 4, paddingRight: narrow ? 34 : 30, ...(narrow ? tileWrap : null) }}>
                      <span style={{ color: active ? C.accent : C.textFaint, marginTop: 1 }}><SkillIcon size={narrow ? 15 : 16} data-tile-icon="skill" /></span>
                      <span style={{ minWidth: 0 }}>{s.label}</span>
                    </div>
                    <div style={{ fontSize: narrow ? 12 : 13, color: C.textMute, lineHeight: 1.45, ...(narrow ? clamp3 : null) }}>{s.description}</div>
                  </button>
                  <button
                    onClick={() => openSkillEditor(s.key)}
                    title={`Rediger «${s.label}»`}
                    aria-label={`Rediger skillen ${s.label}`}
                    style={{
                      position: 'absolute', top: narrow ? 6 : 12, right: narrow ? 6 : 12,
                      border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
                      borderRadius: 6, width: narrow ? 32 : 22, height: narrow ? 32 : 22, lineHeight: 0,
                      cursor: 'pointer', padding: 0,
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    }}><PenIcon /></button>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
