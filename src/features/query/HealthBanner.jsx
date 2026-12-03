import { C, card } from '../../theme/theme.js'

// Shown until every dokumentbank is loaded on the server: analysis is blocked
// until then.
export function HealthBanner({ health }) {
  return (
    <>
      {health.state !== 'ready' && (
        <div style={{
          ...card, padding: '0.9rem 1.25rem', marginBottom: 16,
          border: `1px solid ${health.state === 'error' ? C.danger : C.borderHi}`,
          background: health.state === 'error' ? C.dangerBg : C.accentBg,
        }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4,
            color: health.state === 'error' ? C.danger : C.text }}>
            {health.state === 'error' ? 'Serveren er ikke klar'
              : health.state === 'connecting' ? 'Serveren starter opp…'
              : 'Laster inn dokumentbanker…'}
          </div>
          <div style={{ fontSize: 13, color: C.textMute }}>
            {health.message || (health.state === 'error'
              ? 'Kunne ikke laste alle dokumentbankene.'
              : 'Venter på at alle dokumentbanker er lastet inn før analyse kan kjøres.')}
          </div>
          {health.expected.length > 0 && (
            <div style={{ fontSize: 12, color: C.textFaint, marginTop: 6 }}>
              {health.loaded.length}/{health.expected.length} dokumentbanker lastet
              {(() => {
                const remaining = health.expected.filter(
                  n => !health.loaded.includes(n) && !(health.failed || {})[n])
                return remaining.length > 0 ? ` · gjenstår: ${remaining.join(', ')}` : ''
              })()}
              {Object.keys(health.failed || {}).length > 0 &&
                ` · feilet: ${Object.keys(health.failed).join(', ')}`}
            </div>
          )}
        </div>
      )}
    </>
  )
}
