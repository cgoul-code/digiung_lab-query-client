import { PenIcon } from '../../components/icons.jsx'
import { LoadingDots } from '../../components/LoadingDots.jsx'
import { C } from '../../theme/theme.js'

// The analysemaler the bank offers, as tiles. A template made here can be
// edited from its tile.
export function TemplateTiles({ availableQueryTypes, queryTypesErr, activeSkill, queryType, queryTypeDefs, loading, setQueryType, setActiveSkill, openTemplateEditor }) {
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
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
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
                padding: '16px', borderRadius: 12, cursor: 'pointer', textAlign: 'left',
                border: `1px solid ${C.border}`,
                boxShadow: active ? `inset 0 0 0 1px ${C.accent}` : 'none',
                background: active ? C.accentBg : C.surface,
                fontFamily: 'inherit', transition: 'background-color .15s ease-out, box-shadow .15s ease-out',
              }}>
                <div style={{ fontSize: 14, fontWeight: 500, color: C.text, marginBottom: 4, paddingRight: editable ? 48 : 20 }}>{qt.label}</div>
                <div style={{ fontSize: 13, color: C.textMute, lineHeight: 1.45 }}>{qt.description}</div>
              </button>
              <div aria-hidden="true" style={{
                position: 'absolute', top: 16, right: 16,
                width: 8, height: 8, borderRadius: 99,
                background: active ? C.accent : 'transparent',
                border: `1px solid ${active ? C.accent : C.borderHi}`,
              }} />
              {editable && (
                <button
                  disabled={loading}
                  onClick={() => openTemplateEditor(qt.key)}
                  title={`Rediger «${qt.label}»`}
                  aria-label={`Rediger analysemalen ${qt.label}`}
                  style={{
                    position: 'absolute', top: 12, right: 32,
                    border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
                    borderRadius: 6, width: 22, height: 22, lineHeight: 0,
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
