import { SettingsIcon } from '../components/icons.jsx'
import { InfoButton } from '../components/InfoButton.jsx'
import { APP_INFO } from '../content/copy.js'
import { lockedWhile } from '../theme/styles.js'
import { C } from '../theme/theme.js'

// The sticky top bar: the name, the bank picker and the settings button.
export function TopBar({ indexes, loading, selectedIndex, selectedIndexRef, setSelectedIndex, setQueryType, bankLabels, setSettingsOpen, settingsOpen }) {
  return (
    <header style={{
      position: 'sticky', top: 0, zIndex: 50,
      background: C.headerBg, backdropFilter: 'blur(8px)',
      borderBottom: `1px solid ${C.border}`,
    }}>
      <div style={{ maxWidth: 1440, margin: '0 auto', padding: '12px 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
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
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: C.text, lineHeight: 1.2 }}>DokumentLab</div>
              <InfoButton
                title={APP_INFO.title}
                paragraphs={APP_INFO.paragraphs}
                steps={APP_INFO.steps}
                footnote={APP_INFO.footnote}
              />
            </div>
            <div style={{ fontSize: 13, color: C.textMute, lineHeight: 1.2 }}>Hele samlingen, dokument for dokument</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {indexes.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, ...lockedWhile(loading) }} inert={loading || undefined} aria-disabled={loading || undefined}>
              <span style={{ fontSize: 12, color: C.textFaint }}>Dokumentbank:</span>
              <select
                value={selectedIndex}
                disabled={loading}
                onChange={e => {
                  selectedIndexRef.current = e.target.value
                  setSelectedIndex(e.target.value)
                  // Switching index always proposes "Fri analyse" first.
                  setQueryType('free')
                }}
                style={{
                  padding: '6px 10px', fontSize: 13, fontFamily: 'inherit',
                  border: `1px solid ${C.border}`, borderRadius: 8,
                  background: C.surface, color: C.text, cursor: 'pointer',
                }}>
                {indexes.map(name => <option key={name} value={name}>{bankLabels[name] || name}</option>)}
              </select>
            </div>
          )}
          <button
            onClick={() => setSettingsOpen(true)}
            title="Innstillinger"
            aria-haspopup="dialog"
            style={{
              padding: '7px 9px', borderRadius: 8, border: `1px solid ${C.border}`,
              background: settingsOpen ? C.accentBg : C.surface, cursor: 'pointer', fontSize: 15,
              color: settingsOpen ? C.accent : C.textMute, lineHeight: 1,
            }}
          ><SettingsIcon /></button>
        </div>
      </div>
    </header>
  )
}
