import { C } from '../../theme/theme.js'

// During a build: the running log of document events.
export function BuildEventLog({ job, docEvents }) {
  return (
    <>
      {job.status === 'running' && docEvents.length > 0 && (
        <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, padding: '8px 12px', maxHeight: '50vh', overflowY: 'auto' }}>
          {docEvents.map((ev, i) => (
            <div key={i} style={{ fontSize: 12, color: ev.event === 'doc_failed' ? C.danger : ev.event === 'doc_skipped' ? C.warn : ev.event === 'doc_done' ? C.success : C.textMute, padding: '2px 0' }}>
              <span style={{ fontFamily: 'monospace', marginRight: 6, color: C.textFaint }}>
                {ev.event === 'doc_done' && '✓'}
                {ev.event === 'doc_failed' && '✗'}
                {ev.event === 'doc_skipped' && '~'}
                {ev.event === 'skip' && '·'}
                {ev.event === 'start' && '▶'}
                {ev.event === 'done' && '■'}
                {ev.event === 'reload' && '↻'}
                {ev.event === 'error' && '!'}
              </span>
              {ev.tittel || ev.message || ev.event}
            </div>
          ))}
        </div>
      )}
    </>
  )
}
