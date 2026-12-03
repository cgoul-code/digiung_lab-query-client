import { LoadingDots } from '../../components/LoadingDots.jsx'
import { Tag } from '../../components/Tag.jsx'
import { btn } from '../../theme/styles.js'
import { C, card } from '../../theme/theme.js'

// Every template, with a tick for whether the chosen bank offers it.
export function TemplateList({ composing, indexes, bank, selectBank, types, bankName, bankMap, bankPick, setBankPick, busy, startEdit, setBuiltin, remove, setViewing, saveBank, bankMsg }) {
  return (
    <>
      {!composing && (
        <div style={{ ...card, padding: '1rem 1.25rem', marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 4 }}>
            Malene, og hvilke av dem dokumentbanken tilbyr
          </div>
          <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.6, marginBottom: 12 }}>
            Kryss av malene banken skal tilby i analysevisningen. Innebygde maler er
            en del av standardoppsettet og kan bare leses; egne maler kan redigeres,
            slettes — eller flyttes til de innebygde når de er ferdige.
          </div>

          {(indexes || []).length > 0 && (
            <select
              value={bank}
              onChange={e => selectBank(e.target.value)}
              disabled={types === null}
              style={{
                padding: '7px 10px', fontSize: 13, fontFamily: 'inherit', fontWeight: 600,
                border: `1px solid ${C.border}`, borderRadius: 8,
                background: C.surface, color: C.text, maxWidth: 340,
                cursor: types === null ? 'not-allowed' : 'pointer',
              }}>
              <option value="">Velg dokumentbank…</option>
              {(indexes || []).map(n => <option key={n} value={n}>{bankName(n)}</option>)}
            </select>
          )}

          <div style={{ fontSize: 11, color: C.textFaint, margin: '10px 0 6px' }}>
            {!bank
              ? 'Velg en dokumentbank for å styre hvilke maler den tilbyr. Malene under finnes uansett.'
              : Array.isArray(bankMap?.[bank])
                ? 'Banken har en egen liste i dag.'
                : 'Banken følger standardreglene i dag — lagrer du her, får den sin egen liste.'}
          </div>

          {types === null ? (
            <div style={{ fontSize: 13, color: C.textMute, display: 'inline-flex', alignItems: 'center' }}>
              Henter analysemaler<LoadingDots />
            </div>
          ) : (
            <div style={{ border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg, overflow: 'hidden' }}>
              {types.map((r, i) => (
                <div key={r.key} style={{
                  display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px',
                  borderTop: i === 0 ? 'none' : `1px solid ${C.border}`, flexWrap: 'wrap',
                }}>
                  <input
                    type="checkbox"
                    checked={!!bankPick?.has(r.key)}
                    disabled={!bankPick}
                    aria-label={`${r.label || r.key} tilbys av banken`}
                    title={bankPick ? `Tilbys av ${bankName(bank)}` : 'Velg en dokumentbank først'}
                    onChange={() => setBankPick(prev => {
                      const next = new Set(prev)
                      if (next.has(r.key)) next.delete(r.key); else next.add(r.key)
                      return next
                    })}
                    style={{ marginTop: 4, cursor: bankPick ? 'pointer' : 'not-allowed' }}
                  />
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 2 }}>
                      {/* The display name, as on the analysis screen; the key
                          the server uses is in the tooltip. */}
                      <span title={`Nøkkel: ${r.key}`} style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{r.label || r.key}</span>
                      <Tag tone={r.editable ? 'success' : 'neutral'}>{r.editable ? 'EGEN' : 'INNEBYGD'}</Tag>
                      {r.structured && <Tag tone="accent">STRUKTURERT</Tag>}
                    </div>
                    {r.description && (
                      <div style={{ fontSize: 12.5, color: C.textMute, lineHeight: 1.5 }}>{r.description}</div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {r.editable ? (
                      <>
                        <button onClick={() => startEdit(r)} disabled={busy} style={btn.ghost}>Rediger</button>
                        <button onClick={() => setBuiltin(r, true)} disabled={busy} style={btn.ghost}
                          title="Flytt malen til de innebygde: den blir en del av standardoppsettet og låses for redigering">
                          Gjør innebygd
                        </button>
                        <button onClick={() => remove(r)} disabled={busy} style={btn.danger}>Slett</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => setViewing(r)} style={btn.ghost}>Se instruksjonene</button>
                        {r.custom && (
                          <button onClick={() => setBuiltin(r, false)} disabled={busy} style={btn.ghost}
                            title="Flytt malen tilbake til egne maler, slik at den kan redigeres igjen">
                            Gjør redigerbar
                          </button>
                        )}
                        {r.has_override && (
                          <button onClick={() => remove(r)} disabled={busy} style={btn.danger}
                            title="Fjern en tidligere endring og bruk instruksjonene som følger med">
                            Tilbakestill
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {bank && bankPick && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
              <button onClick={saveBank} disabled={busy} style={btn.primary}>
                {busy ? 'Lagrer…' : 'Lagre for denne banken'}
              </button>
              <button onClick={() => selectBank(bank)} disabled={busy} style={btn.ghost}>Forkast endringer</button>
              {bankMsg && <span style={{ fontSize: 12, color: C.success }}>{bankMsg}</span>}
            </div>
          )}
        </div>
      )}
    </>
  )
}
