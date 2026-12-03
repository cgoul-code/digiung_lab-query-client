import { useEffect, useRef, useState } from 'react'
import { webserverEndPoint } from '../../api/config.js'
import { isHttpUrl } from '../../lib/url.js'
import { btn } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

// Every server change reruns the whole bootstrap, so the field keeps a draft
// and only hands over a complete http(s) URL once typing has paused (audit M4).
const SERVER_URL_DEBOUNCE_MS = 600
export function ServerUrlField({ server, onServerChange }) {
  const [draft, setDraft] = useState(server)
  const valid = isHttpUrl(draft.trim())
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
      <input value={draft} onChange={e => setDraft(e.target.value)}
        aria-label="Server-URL" aria-invalid={!valid || undefined}
        style={{ width: '100%', padding: '8px 12px', border: `1px solid ${valid ? C.border : C.danger}`, borderRadius: 8, fontSize: 13, boxSizing: 'border-box', fontFamily: 'monospace', background: C.surface, color: C.text }} />
      <div style={{ fontSize: 12, marginTop: 6, color: valid ? C.textFaint : C.danger }}>
        {valid
          ? 'Tas i bruk når du slutter å skrive, og huskes i denne nettleseren.'
          : 'Skriv en full adresse som begynner med http:// eller https://, med et fullt vertsnavn (f.eks. server.example.no) eller localhost.'}
      </div>
      <button type="button"
        onClick={() => { setDraft(webserverEndPoint); onServerChange(webserverEndPoint) }}
        disabled={server === webserverEndPoint && draft.trim() === webserverEndPoint}
        style={{ ...btn.ghost, marginTop: 10 }}>
        Tilbakestill til standard
      </button>
    </>
  )
}
