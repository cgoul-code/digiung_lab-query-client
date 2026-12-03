import { lockedWhile } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// The one choice under the tiles: samtale for a skill, or merging the
// findings for a template.
export function RunModeOptions({ activeSkill, skillIsDialog, loading, chatOn, setSkillChat, includeAggregate, setIncludeAggregate }) {
  return (
    <>
      {activeSkill && (
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12, cursor: skillIsDialog ? 'default' : 'pointer', ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
        <input type="checkbox" checked={chatOn} disabled={skillIsDialog} onChange={e => setSkillChat(e.target.checked)} style={{ marginTop: 3 }} />
        <span>
          <span style={{ fontSize: 13, color: C.text }}>
            {skillIsDialog ? 'Dialog — skillen husker samtalen og kan spørre tilbake' : 'Samtalemodus — still oppfølgingsspørsmål'}
          </span>
          <span style={{ display: 'block', fontSize: 12, color: C.textMute, lineHeight: 1.5 }}>
            {skillIsDialog
              ? 'Denne skillen er dialogbasert: svarene samles i én samtale, og den stiller oppklarende spørsmål når den trenger det. Start en ny samtale når du bytter tema.'
              : 'Svarene samles i én samtale, og skillen husker det som er spurt og svart når du spør videre. Start en ny samtale når du bytter tema. Uten dette er hvert spørsmål et nytt, frittstående søk.'}
          </span>
        </span>
      </label>
      )}
      {!activeSkill && (
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12, cursor: 'pointer' }}>
        <input type="checkbox" checked={includeAggregate} onChange={e => setIncludeAggregate(e.target.checked)} style={{ marginTop: 3 }} />
        <span>
          <span style={{ fontSize: 13, color: C.text }}>Slå sammen funn til én liste på tvers av dokumentene</span>
          <span style={{ display: 'block', fontSize: 12, color: C.textMute, lineHeight: 1.5 }}>
            Funn som går igjen i flere dokumenter slås sammen til en samlet liste.
            Uten dette får du kun analysen av hvert dokument for seg — det går raskere.
          </span>
        </span>
      </label>
      )}
    </>
  )
}
