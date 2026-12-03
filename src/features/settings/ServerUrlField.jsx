import { useEffect, useRef, useState } from 'react'
import { fetchHealth, isHealthBody } from '../../api/catalog.js'
import { webserverEndPoint } from '../../api/config.js'
import { isHttpUrl } from '../../lib/url.js'
import { btn } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// Every server change reruns the whole bootstrap, so the field keeps a draft
// and only hands over a complete http(s) URL once typing has paused (audit M4).
const SERVER_URL_DEBOUNCE_MS = 600
const TEST_TIMEOUT_MS = 8000

// «Test tilkobling»: one /health call to the address in the field, with how
// long it took. A 503 is a server that answers but is still loading its banks.
// Only the health JSON counts as an answer: any other server that says 200 —
// the app's own address, a proxy's error page — is reported as the wrong one.
async function testServer(base) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS)
  const start = performance.now()
  const ms = () => Math.round(performance.now() - start)
  try {
    const res = await fetchHealth(base, controller.signal)
    const took = ms()
    let body = null
    try { body = await res.json() } catch { /* not JSON at all */ }
    if (!isHealthBody(body)) {
      return {
        ok: false,
        text: res.ok || res.status === 503
          ? `Feil – adressen svarer (HTTP ${res.status}, ${took} ms), men ikke som DokumentLab-serveren`
          : `Feil – serveren svarte med HTTP ${res.status} (${took} ms)`,
      }
    }
    if (!res.ok && res.status !== 503) return { ok: false, text: `Feil – serveren svarte med HTTP ${res.status} (${took} ms)` }
    return { ok: true, text: `OK – svarte på ${took} ms${body.ready ? '' : ', laster fortsatt dokumentbankene'}` }
  } catch (e) {
    return {
      ok: false,
      text: e.name === 'AbortError'
        ? `Feil – ingen svar etter ${ms()} ms`
        : `Feil – fikk ikke kontakt med ${base} (${ms()} ms)`,
    }
  } finally {
    clearTimeout(timer)
  }
}

export function ServerUrlField({ server, onServerChange }) {
  const [draft, setDraft] = useState(server)
  const valid = isHttpUrl(draft.trim())
  const [check, setCheck] = useState(null)   // null | 'busy' | { ok, text }
  // Each test run gets a number; editing the address moves it on, so the
  // answer for an address that is no longer in the field is dropped.
  const runRef = useRef(0)
  const runCheck = async () => {
    const run = ++runRef.current
    setCheck('busy')
    const result = await testServer(draft.trim().replace(/\/$/, ''))
    if (run === runRef.current) setCheck(result)
  }
  useEffect(() => {
    const value = draft.trim()
    if (value === server || !isHttpUrl(value)) return
    const t = setTimeout(() => onServerChange(value), SERVER_URL_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [draft, server, onServerChange])
  // Closing the settings before the pause is over still applies a valid URL.
  const latest = useRef({ draft, server, onServerChange })
  useEffect(() => { latest.current = { draft, server, onServerChange } })
  useEffect(() => () => {
    const { draft: d, server: cur, onServerChange: apply } = latest.current
    const value = d.trim()
    if (value !== cur && isHttpUrl(value)) apply(value)
  }, [])
  return (
    <>
      <input value={draft} onChange={e => { setDraft(e.target.value); runRef.current++; setCheck(null) }}
        aria-label="Server-URL" aria-invalid={!valid || undefined}
        style={{ width: '100%', padding: '8px 12px', border: `1px solid ${valid ? C.border : C.danger}`, borderRadius: 8, fontSize: 13, boxSizing: 'border-box', fontFamily: 'monospace', background: C.surface, color: C.text }} />
      <div style={{ fontSize: 12, marginTop: 6, color: valid ? C.textFaint : C.danger }}>
        {valid
          ? 'Tas i bruk når du slutter å skrive, og huskes i denne nettleseren.'
          : 'Skriv en full adresse som begynner med http:// eller https://, med et fullt vertsnavn (f.eks. server.example.no) eller localhost.'}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
        <button type="button" onClick={runCheck} disabled={!valid || check === 'busy'} style={btn.ghost}>
          {check === 'busy' ? 'Tester…' : 'Test tilkobling'}
        </button>
        <button type="button"
          onClick={() => { setDraft(webserverEndPoint); setCheck(null); onServerChange(webserverEndPoint) }}
          disabled={server === webserverEndPoint && draft.trim() === webserverEndPoint}
          style={btn.ghost}>
          Tilbakestill til standard
        </button>
      </div>
      <div role="status" style={{ fontSize: 12.5, marginTop: 8, fontWeight: 500, minHeight: '1.2em',
        color: check?.ok ? C.success : C.danger }}>
        {check && check !== 'busy' ? check.text : ''}
      </div>
    </>
  )
}
