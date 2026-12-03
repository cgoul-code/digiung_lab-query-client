import { AnalysisIcon, PenIcon } from '../../components/icons.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { C } from '../../theme/theme.js'

// The analysemaler the bank offers, as tiles. A template made here can be
// edited from its tile.
// Long descriptions stop after three lines on a phone, where two tiles share a row.
const tileWrap = { overflowWrap: 'break-word', hyphens: 'auto' }
const clamp3 = { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }

export function TemplateTiles({ availableQueryTypes, queryTypesErr, activeSkill, queryType, queryTypeDefs, loading, setQueryType, setActiveSkill, openTemplateEditor }) {
  const narrow = useNarrow()
  return (
    <>
      {!availableQueryTypes ? (
        <div style={{
          padding: '12px 14px', borderRadius: 10, fontSize: 13, lineHeight: 1.5,
          border: `1px solid ${queryTypesErr ? C.danger : C.border}`,
          background: queryTypesErr ? C.dangerBg : C.surface,
          color: queryTypesErr ? C.danger : C.textMute,
        }}>
          {queryTypesErr
            ? `${queryTypesErr} Last siden på nytt — hvilke maler banken tilbyr kan ikke vises uten.`
            : <>Henter analysemaler<LoadingDots /></>}
        </div>
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fit, minmax(200px, 1fr))', gap: narrow ? 8 : 12 }}>
        {availableQueryTypes.map(qt => {
          const active = !activeSkill && queryType === qt.key
          // A template made here can be edited; a built-in is read-only, and
          // the server says which is which.
          const cfg = queryTypeDefs[qt.key]
          const editable = !!cfg?.custom && !cfg?.builtin
          return (
            // The card is a button, so the pencil has to sit beside it
            // rather than inside it.
            <div key={qt.key} style={{ position: 'relative', display: 'flex' }}>
              <button disabled={loading} onClick={() => { setQueryType(qt.key); setActiveSkill('') }} style={{
                flex: 1, minWidth: 0,
                padding: narrow ? '12px' : '16px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                border: `1px solid ${C.border}`,
                boxShadow: active ? `inset 0 0 0 1px ${C.accent}` : 'none',
                background: active ? C.accentBg : C.surface,
                fontFamily: 'inherit', transition: 'background-color .15s ease-out, box-shadow .15s ease-out',
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: narrow ? 13.5 : 14, fontWeight: 500, color: C.text, marginBottom: 4, paddingRight: editable ? (narrow ? 34 : 48) : 20, ...(narrow ? tileWrap : null) }}>
                  <span style={{ color: active ? C.accent : C.textFaint, marginTop: 1 }}><AnalysisIcon size={narrow ? 15 : 16} data-tile-icon="analysis" /></span>
                  <span style={{ minWidth: 0 }}>{qt.label}</span>
                </div>
                <div style={{ fontSize: narrow ? 12 : 13, color: C.textMute, lineHeight: 1.45, ...(narrow ? clamp3 : null) }}>{qt.description}</div>
              </button>
              {/* On a phone an editable tile drops the dot for its pencil;
                  the tile's colour still says which one is chosen. */}
              {!(narrow && editable) && <div aria-hidden="true" style={{
                position: 'absolute', top: narrow ? 14 : 16, right: narrow ? 12 : 16,
                width: 8, height: 8, borderRadius: 99,
                background: active ? C.accent : 'transparent',
                border: `1px solid ${active ? C.accent : C.borderHi}`,
              }} />}
              {editable && (
                <button
                  disabled={loading}
                  onClick={() => openTemplateEditor(qt.key)}
                  title={`Rediger «${qt.label}»`}
                  aria-label={`Rediger analysemalen ${qt.label}`}
                  style={{
                    position: 'absolute', top: narrow ? 6 : 12, right: narrow ? 6 : 32,
                    border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
                    borderRadius: 6, width: narrow ? 32 : 22, height: narrow ? 32 : 22, lineHeight: 0,
                    cursor: 'pointer', padding: 0,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  }}><PenIcon /></button>
              )}
            </div>
          )
        })}
      </div>
      )}
    </>
  )
}
