import { LANGUAGES } from '../../content/fields.js'
import { lockedWhile } from '../../theme/styles.js'
import { C, metaLabel } from '../../theme/theme.js'

// The question's label, and the answer language beside it.
export function QuestionHeader({ loading, language, setLanguage }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px 12px', marginBottom: 6, ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
      <label htmlFor="analysis-question" style={{ ...metaLabel }}>Spørsmål til dokumentene</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <label htmlFor="analysis-language" style={{ ...metaLabel }}>Svarspråk</label>
        <select
          id="analysis-language"
          value={language}
          onChange={e => setLanguage(e.target.value)}
          style={{
            padding: '4px 8px', borderRadius: 8,
            border: `1px solid ${C.borderHi}`, background: C.surface,
            fontSize: 12.5, color: C.text, fontFamily: 'inherit', cursor: 'pointer',
          }}>
          {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
      </div>
    </div>
  )
}
