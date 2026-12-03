import { HistoryIcon, SettingsIcon } from '../components/icons.jsx'
import { InfoButton } from '../components/InfoButton.jsx'
import { APP_INFO } from '../content/copy.js'
import { useCompact, useNarrow } from '../hooks/useMediaQuery.js'
import { C } from '../theme/theme.js'
import { BankPicker } from './BankPicker.jsx'

// The sticky top bar: the name, the bank picker and the settings button. On
// phones and tablets it also opens the samtalelogg; on phones the bank picker
// moves to the top of the page (App) so everything here fits in one row.
export function TopBar({ bankPicker, setSettingsOpen, settingsOpen, onOpenHistory, historyOpen }) {
  const compact = useCompact()
  const narrow = useNarrow()
  const iconBtn = (active) => ({
    padding: '7px 9px', borderRadius: 8, border: `1px solid ${C.border}`,
    background: active ? C.accentBg : C.surface, cursor: 'pointer', fontSize: 15,
    color: active ? C.accent : C.textMute, lineHeight: 1, flexShrink: 0,
    ...(narrow ? { width: 44, height: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } : null),
  })
  return (
    <header style={{
      position: 'sticky', top: 0, zIndex: 50,
      background: C.headerBg, backdropFilter: 'blur(8px)',
      borderBottom: `1px solid ${C.border}`,
      paddingTop: 'env(safe-area-inset-top)',
    }}>
      <div style={{
        maxWidth: 1440, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: narrow ? '8px max(16px, env(safe-area-inset-right)) 8px max(16px, env(safe-area-inset-left))'
          : compact ? '12px 24px' : '12px 32px',
        gap: narrow ? 10 : 16,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: narrow ? 10 : 14, minWidth: 0 }}>
          {compact && (
            <button onClick={onOpenHistory} title="Samtalelogg" aria-label="Samtalelogg"
              aria-haspopup="dialog" aria-expanded={historyOpen} style={iconBtn(historyOpen)}>
              <HistoryIcon />
            </button>
          )}
          {/* A page with a folded corner, checked: documents, and the
              analysis run across them. Two strokes, so it stays legible at 32px. */}
          <div style={{
            width: 32, height: 32, borderRadius: 8, flexShrink: 0,
            background: `linear-gradient(135deg, ${C.accent}, #60A5FA)`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff"
              strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M13.5 3.5H8A2 2 0 0 0 6 5.5v13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8z" />
              <path d="M13.5 3.5V8H18" />
              <path d="M9.5 13.8l1.9 1.9L15 12" />
            </svg>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: C.text, lineHeight: 1.2 }}>DokumentLab</div>
              <InfoButton
                title={APP_INFO.title}
                paragraphs={APP_INFO.paragraphs}
                steps={APP_INFO.steps}
                footnote={APP_INFO.footnote}
              />
            </div>
            {!narrow && (
              <div style={{ fontSize: 13, color: C.textMute, lineHeight: 1.2 }}>Hele samlingen, dokument for dokument</div>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          {!narrow && bankPicker}
          <button
            onClick={() => setSettingsOpen(true)}
            title="Innstillinger"
            aria-label="Innstillinger"
            aria-haspopup="dialog"
            style={iconBtn(settingsOpen)}
          ><SettingsIcon /></button>
        </div>
      </div>
    </header>
  )
}
