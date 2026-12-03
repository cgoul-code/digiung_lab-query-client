import { useContext, useId, useState } from 'react'
import { apiFetch } from '../../../api/client.js'
import { ServerContext } from '../../../app/contexts.js'
import { LoadingDots } from '../../../components/LoadingDots.jsx'
import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { reportFilename } from '../../../lib/format.js'
import { tapTarget } from '../../../theme/styles.js'
import { C } from '../../../theme/theme.js'

// The report is generated from the finished job, which the server keeps in
// memory for an hour (JOB_TTL_SECONDS) and forgets on restart. Fetching it
// here rather than navigating lets an expired job be explained instead of
// leaving the user on a raw JSON error page.
const JOB_TTL_MS = 60 * 60 * 1000
const FORMATS = [
  { fmt: 'docx', query: '', label: 'Last ned rapport (.docx)' },
  { fmt: 'pdf', query: '?format=pdf', label: 'Last ned PDF' },
]

// An analysis reopened from the samtalelogg has no job behind it any more (or
// only for what is left of the hour): say so, rather than hide the buttons.
// `jobServer` is the server that ran it (missing on entries saved before it
// was stored); another server has never heard of the job.
export function ReportDownloads({ jobId, jobServer, finishedAt, question }) {
  const narrow = useNarrow()
  const server = useContext(ServerContext).replace(/\/$/, '')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [openedAt] = useState(() => Date.now())
  const expired = !jobId || (finishedAt != null && openedAt - finishedAt > JOB_TTL_MS)
  if (jobId && jobServer && jobServer !== server) return <ReportUnavailable otherServer={jobServer} />
  if (expired) return <ReportUnavailable />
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
        {FORMATS.map(({ fmt, query, label }) => {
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
                opacity: busy && busy !== fmt ? 0.5 : 1, ...tapTarget(narrow),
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

function ReportUnavailable({ otherServer }) {
  const narrow = useNarrow()
  const id = useId()
  return (
    <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${C.border}` }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {FORMATS.map(({ fmt, label }) => (
          <button key={fmt} type="button" disabled aria-describedby={id} style={{
            fontSize: 13, color: C.textFaint, padding: '7px 14px', borderRadius: 8, fontWeight: 500,
            border: `1px solid ${C.border}`, background: C.bg, fontFamily: 'inherit', cursor: 'not-allowed',
            ...tapTarget(narrow),
          }}>{label}</button>
        ))}
      </div>
      <div id={id} style={{ fontSize: 12.5, color: C.textMute, marginTop: 8, lineHeight: 1.5 }}>
        {otherServer
          ? <>Analysen ble kjørt på en annen server ({otherServer}), så rapporten kan ikke lastes ned
            herfra. Bytt tilbake til den serveren, eller kjør analysen på nytt.</>
          : <>Rapporten kan bare lastes ned den første timen etter at analysen er kjørt. Serveren har ikke
            lenger denne analysen, så kjør den på nytt for å få .docx eller PDF.</>}
        {' '}«Kopier» og «.md» øverst i kortet virker fortsatt.
      </div>
    </div>
  )
}
