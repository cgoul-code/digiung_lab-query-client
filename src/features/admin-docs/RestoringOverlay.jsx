import { LoadingDots } from '../../components/LoadingDots.jsx'
import { C, card } from '../../theme/theme.js'

// Covers the panel while the session's changes are being undone.
export function RestoringOverlay({ restoring }) {
  return (
    <>
      {restoring && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 500,
          background: 'rgba(15,23,42,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{ ...card, padding: '1.25rem 1.5rem', width: 'min(380px, 86vw)', textAlign: 'center' }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.text, marginBottom: 8 }}>
              Tilbakestiller listen<LoadingDots />
            </div>
            <div style={{ fontSize: 12.5, color: C.textMute }}>
              {restoring.done} av {restoring.total} endringer angret
            </div>
          </div>
        </div>
      )}
    </>
  )
}
