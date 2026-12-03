import { useState } from 'react'
import { Modal } from '../../components/Modal.jsx'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { tapTarget } from '../../theme/styles.js'
import { C, metaLabel } from '../../theme/theme.js'
import { THEME_LIST } from '../../theme/themes.js'
import { ServerUrlField } from './ServerUrlField.jsx'
import { SettingsMenuRow } from './SettingsMenuRow.jsx'

// Settings sit in a modal overlay on top of the app: dismissed with the close
// button, a click on the backdrop, or Escape. The page behind it can't scroll
// while it is open.
// Everything administrative, behind one ⚙: the two settings open in place, the
// two panels take over the screen and close this on the way out.
export function SettingsModal({ open, onClose, server, onServerChange, themeName, onThemeChange, onOpenDocs, onOpenTemplates, onOpenSkills }) {
  const [pane, setPane] = useState('')   // '' is the menu itself
  const tap = tapTarget(useNarrow())

  // Each open starts at the menu — a pane left over from last time is not where
  // anyone expects to land. Adjusted during render, like Modal's own size.
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) setPane('')
  }

  const back = (
    <button onClick={() => setPane('')} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 16,
      padding: '6px 12px', borderRadius: 8, cursor: 'pointer',
      border: `1px solid ${C.border}`, background: C.surface, color: C.textMute,
      fontSize: 12.5, fontFamily: 'inherit', ...tap,
    }}>‹ Innstillinger</button>
  )

  return (
    <Modal open={open} onClose={onClose}
      title={pane === 'server' ? 'Server-URL' : pane === 'tema' ? 'Fargetema' : 'Innstillinger'}>
      {pane === '' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <SettingsMenuRow
            title="Server-URL"
            description="Hvilken server klienten henter dokumentbanker og analyser fra."
            onClick={() => setPane('server')} />
          <SettingsMenuRow
            title="Fargetema"
            description="Utseendet i appen."
            onClick={() => setPane('tema')} />
          <SettingsMenuRow
            title="Administrer dokumentbank"
            description="Legg til og rediger dokumenter, bygg banken, og sett eksempelspørsmålene."
            onClick={onOpenDocs} />
          <SettingsMenuRow
            title="Administrer analysemaler"
            description="Lag og rediger maler, og velg hvilke den enkelte banken tilbyr."
            onClick={onOpenTemplates} />
          <SettingsMenuRow
            title="Administrer skills"
            description="Prompter som svarer raskt ut fra ett søk i hele banken. Last opp som .md-filer, og slå dem på per bank."
            onClick={onOpenSkills} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
            <button onClick={onClose} style={{
              padding: '8px 18px', borderRadius: 8, border: `1px solid ${C.border}`,
              background: C.surface, color: C.text, cursor: 'pointer',
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit', ...tap,
            }}>Lukk</button>
          </div>
        </div>
      )}

      {pane === 'server' && (
        <>
          {back}
          <div style={{ ...metaLabel, marginBottom: 8 }}>Server-URL</div>
        <ServerUrlField server={server} onServerChange={onServerChange} />

        </>
      )}

      {pane === 'tema' && (
        <>
        {back}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {THEME_LIST.map(t => {
            const selected = t.key === themeName
            return (
              <button key={t.key} onClick={() => onThemeChange(t.key)}
                title={t.label}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  padding: '6px 10px', borderRadius: 8, cursor: 'pointer',
                  border: `1px solid ${selected ? C.accent : C.border}`,
                  background: selected ? C.accentBg : C.surface,
                  color: selected ? C.accent : C.text,
                  fontSize: 13, fontWeight: 500, fontFamily: 'inherit', ...tap,
                }}>
                <span style={{
                  width: 16, height: 16, borderRadius: 999,
                  background: t.swatch, border: `1.5px solid ${C.border}`,
                  display: 'inline-block',
                }} />
                {t.label}
              </button>
            )
          })}
        </div>

        </>
      )}
    </Modal>
  )
}
