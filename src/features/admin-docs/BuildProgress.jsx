import { LoadingDots } from '../../components/LoadingDots.jsx'
import { formatEta } from '../../lib/format.js'
import { C } from '../../theme/theme.js'

// During a build: the count, the bar, the time left and the document in work.
export function BuildProgress({ job, startEvt, current, total, etaSeconds, pct, finalizing, finalizingMsg, docInFlight, lastStart, remaining, etaMs, fmtDur }) {
  return (
    <>
      {job.status === 'running' && startEvt && (
        <div style={{ padding: '14px 16px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: C.text, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
              {current}<span style={{ color: C.textFaint, fontWeight: 500 }}> / {total}</span>
            </div>
            <div style={{ fontSize: 13, color: C.textMute }}>dokumenter fullført</div>
            {etaSeconds != null && (
              <div style={{ fontSize: 13, color: C.textFaint }}>· {formatEta(etaSeconds)} igjen</div>
            )}
            <div style={{ marginLeft: 'auto', fontSize: 18, fontWeight: 700, color: C.accent, fontVariantNumeric: 'tabular-nums' }}>
              {pct}%
            </div>
          </div>

          <div style={{ height: 12, background: C.border, borderRadius: 99, overflow: 'hidden', marginBottom: 12 }}>
            <div
              className={finalizing ? 'reindex-bar-indeterminate' : undefined}
              style={{
                height: '100%',
                width: `${pct}%`,
                background: `linear-gradient(90deg, ${C.accent}, #60A5FA)`,
                borderRadius: 99,
                transition: 'width .4s ease-out',
                minWidth: pct > 0 ? 8 : 0,
              }}
            />
          </div>

          {finalizing ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: C.textMute }}>
              <LoadingDots />
              <span>Fullfører — lagrer og laster opp dokumentbank{finalizingMsg ? ` (${finalizingMsg})` : '…'}</span>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 13, marginBottom: docInFlight && lastStart?.tittel ? 8 : 0 }}>
                <span style={{ color: C.text }}>
                  <strong style={{ color: remaining > 0 ? C.accent : C.success }}>{remaining}</strong> gjenstår
                </span>
                {etaMs != null && remaining > 0 && (
                  <span style={{ color: C.textMute }}>{fmtDur(etaMs)} igjen</span>
                )}
              </div>

              {docInFlight && lastStart?.tittel && (
                <div style={{ fontSize: 12, color: C.textFaint, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <LoadingDots />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Behandler: {lastStart.tittel}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}
