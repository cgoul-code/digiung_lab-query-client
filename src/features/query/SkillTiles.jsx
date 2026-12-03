import { PenIcon } from '../../components/icons.jsx'
import { C, metaLabel } from '../../theme/theme.js'

// The bank's skills, as tiles under the templates. Each has a pencil that
// opens it in the skills panel.
export function SkillTiles({ bankSkills, activeSkill, loading, setActiveSkill, openSkillEditor }) {
  return (
    <>
      {bankSkills.length > 0 && (
        <>
          <div style={{ ...metaLabel, margin: '16px 0 8px' }}>Skills — raskt svar fra ett søk i hele banken</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            {bankSkills.map(s => {
              const active = activeSkill === s.key
              return (
                <div key={s.key} style={{ position: 'relative', display: 'flex' }}>
                  <button disabled={loading} onClick={() => setActiveSkill(s.key)} style={{
                    flex: 1, minWidth: 0,
                    padding: '16px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                    border: `1px dashed ${C.borderHi}`,
                    boxShadow: active ? `inset 0 0 0 1px ${C.accent}` : 'none',
                    background: active ? C.accentBg : C.surface, fontFamily: 'inherit',
                    transition: 'background-color .15s ease-out, box-shadow .15s ease-out',
                  }}>
                    <div style={{ fontSize: 14, fontWeight: 500, color: C.text, marginBottom: 4, paddingRight: 30 }}>{s.label}</div>
                    <div style={{ fontSize: 13, color: C.textMute, lineHeight: 1.45 }}>{s.description}</div>
                  </button>
                  <button
                    onClick={() => openSkillEditor(s.key)}
                    title={`Rediger «${s.label}»`}
                    aria-label={`Rediger skillen ${s.label}`}
                    style={{
                      position: 'absolute', top: 12, right: 12,
                      border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
                      borderRadius: 6, width: 22, height: 22, lineHeight: 0,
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
