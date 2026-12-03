import { useContext, useState } from 'react'
import { apiFetch } from '../../../api/client.js'
import { ServerContext } from '../../../app/contexts.js'
import { LoadingDots } from '../../../components/LoadingDots.jsx'
import { reportFilename } from '../../../lib/format.js'
import { C } from '../../../theme/theme.js'

// The report is generated from the finished job, which the server keeps in
// memory for an hour (JOB_TTL_SECONDS) and forgets on restart. Fetching it
// here rather than navigating lets an expired job be explained instead of
// leaving the user on a raw JSON error page.
export function ReportDownloads({ jobId, question }) {
  const server = useContext(ServerContext).replace(/\/$/, '')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const download = async (e, href, fmt) => {
    e.preventDefault()
    if (busy) return
    setBusy(fmt); setError('')
    try {
      const res = await apiFetch(href)
      if (res.status === 404) {
        throw new Error('Rapporten er ikke lenger tilgjengelig: serveren tar vare på en analyse i én time, '
          + 'og glemmer den ved omstart. Kjør analysen på nytt for å laste ned rapporten.')
      }
      if (!res.ok) throw new Error(`Kunne ikke lage rapporten (feil ${res.status}). Prøv igjen om litt.`)
      const blob = await res.blob()
      const cd = res.headers.get('Content-Disposition') || ''
      const m = /filename\*=UTF-8''([^;]+)/i.exec(cd) || /filename="?([^";]+)"?/i.exec(cd)
      const name = m ? decodeURIComponent(m[1]) : reportFilename(question, fmt)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }
  return (
    <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${C.border}` }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[
          { fmt: 'docx', query: '', label: 'Last ned rapport (.docx)' },
          { fmt: 'pdf', query: '?format=pdf', label: 'Last ned PDF' },
        ].map(({ fmt, query, label }) => {
          const href = `${server}/aggregate/report/${encodeURIComponent(jobId)}${query}`
          return (
            <a key={fmt}
              href={href}
              download
              aria-busy={busy === fmt || undefined}
              onClick={e => download(e, href, fmt)}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 13, color: C.accent, textDecoration: 'none',
                padding: '7px 14px', border: `1px solid ${C.accentSoft}`, borderRadius: 8,
                background: C.accentBg, fontWeight: 500,
                opacity: busy && busy !== fmt ? 0.5 : 1,
              }}>
              {label}{busy === fmt && <LoadingDots />}
            </a>
          )
        })}
      </div>
      {error && <div role="alert" style={{ fontSize: 13, color: C.danger, marginTop: 8 }}>{error}</div>}
    </div>
  )
}
