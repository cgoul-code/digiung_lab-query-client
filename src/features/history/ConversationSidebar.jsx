import { useBankName } from '../../app/contexts.js'
import { AnalysisIcon, ChevronLeftIcon, ChevronRightIcon, SkillIcon, ThreadIcon, UserIcon } from '../../components/icons.jsx'
import { relTime } from '../../lib/format.js'
import { conversationKind, conversationTitle, isSkillEntry } from '../../lib/history.js'
import { SideDrawer } from '../../components/SideDrawer.jsx'
import { useCompact, useNarrow } from '../../hooks/useMediaQuery.js'
import { lockedWhile } from '../../theme/styles.js'
import { C } from '../../theme/theme.js'

const SIDEBAR_TOP = 61  // height of the sticky top bar

// `locked` while a run is active: opening an entry then would replace the
// run's placeholder card and orphan its result (audit H8).
//
// On wide screens a column beside the page that folds to a rail. On phones and
// tablets (`compact`) an overlay drawer, opened from the top bar, that closes
// again once a samtale is picked.
export function ConversationSidebar({ open, onToggle, history, activeId, onSelect, onDelete, onClear, user, locked }) {
  const bankName = useBankName()
  const compact = useCompact()
  const narrow = useNarrow()
  const frame = {
    position: 'sticky', top: SIDEBAR_TOP, alignSelf: 'flex-start',
    height: `calc(100vh - ${SIDEBAR_TOP}px)`,
    borderRight: `1px solid ${C.border}`, background: C.surface,
    display: 'flex', flexDirection: 'column', flexShrink: 0,
  }

  if (compact && !open) return null
  if (!open) {
    return (
      <div style={{ ...frame, width: 40, alignItems: 'center', padding: '10px 0' }}>
        <button onClick={onToggle} title="Vis samtalelogg" style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: 28, height: 28, cursor: 'pointer', fontSize: 15, lineHeight: 1,
        }}><ChevronRightIcon /></button>
        <div style={{
          writingMode: 'vertical-rl', marginTop: 12, fontSize: 11, letterSpacing: '.08em',
          textTransform: 'uppercase', color: C.textFaint, userSelect: 'none',
        }}>Samtalelogg{history.length ? ` · ${history.length}` : ''}</div>
      </div>
    )
  }

  const pick = (entry) => {
    if (locked) return
    if (!compact) { onSelect(entry); return }
    // Close the drawer first: it puts the page's scroll position back as it
    // closes, which would undo the scroll to the top that opening an entry
    // does. The click's effects have run by the next frame.
    onToggle()
    requestAnimationFrame(() => onSelect(entry))
  }
  const content = (
    <>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 12px', borderBottom: `1px solid ${C.border}`,
      }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.text }}>Samtalelogg</div>
          <div style={{ fontSize: 11, color: C.textFaint, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 210 }}
            title={user ? `Logget inn som ${user} — loggen følger deg på tvers av enheter` : 'Ikke innlogget — loggen lagres kun i denne nettleseren'}>
            {user
                ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><UserIcon size={14} />{user}</span>
                : 'Kun denne nettleseren'}
          </div>
        </div>
        <button onClick={onToggle} title={compact ? 'Lukk samtalelogg' : 'Skjul panel'}
          aria-label={compact ? 'Lukk samtalelogg' : 'Skjul panel'} style={{
          border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
          borderRadius: 8, width: narrow ? 44 : 28, height: narrow ? 44 : 28, cursor: 'pointer', fontSize: 15, lineHeight: 1,
          ...(compact ? { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 } : null),
        }}>{compact ? <span aria-hidden="true" style={{ fontSize: 20 }}>×</span> : <ChevronLeftIcon />}</button>
      </div>

      {locked && history.length > 0 && (
        <div style={{ fontSize: 11.5, color: C.textMute, padding: '6px 12px 0' }}>
          Loggen er låst mens analysen kjører.
        </div>
      )}
      <div style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: '8px', ...lockedWhile(locked) }}
        inert={locked || undefined} aria-disabled={locked || undefined}>
        {history.length === 0 ? (
          <div style={{ fontSize: 12, color: C.textFaint, padding: '12px 8px', lineHeight: 1.5 }}>
            Ingen samtaler ennå. Søk eller kjør en analyse, så dukker den opp her.
          </div>
        ) : history.map(entry => {
          const active = entry.id === activeId
          return (
            // The row is a button of its own; the delete button sits beside
            // it in the same box, since buttons can't nest.
            <div key={entry.id} style={{ position: 'relative', marginBottom: 4 }}>
            <button type="button" onClick={() => pick(entry)} title={conversationTitle(entry)}
              aria-current={active || undefined}
              style={{
                display: 'block', width: '100%', textAlign: 'left', fontFamily: 'inherit',
                padding: narrow ? '10px 44px 10px 10px' : '8px 26px 8px 10px',
                borderRadius: 8, cursor: 'pointer',
                background: active ? C.accentBg : 'transparent',
                border: `1px solid ${active ? C.accent : 'transparent'}`,
              }}
              onMouseEnter={e => { if (!active) e.currentTarget.style.background = C.bg }}
              onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}>
              <div style={{
                fontSize: 13, color: active ? C.accent : C.text, fontWeight: active ? 600 : 500,
                lineHeight: 1.35, overflow: 'hidden', textOverflow: 'ellipsis',
                display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
              }}>{conversationTitle(entry)}</div>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 6px', marginTop: 4, fontSize: 11, color: C.textFaint }}>
                <span style={{
                  padding: '1px 6px', borderRadius: 99, background: C.bg, border: `1px solid ${C.border}`,
                  maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{entry.index ? bankName(entry.index) : '—'}</span>
                {conversationKind(entry) && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 3,
                    padding: '1px 6px', borderRadius: 99, background: C.accentBg, color: C.accent, maxWidth: 130,
                  }}>
                    {isSkillEntry(entry) ? <SkillIcon size={11} /> : <AnalysisIcon size={11} />}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{conversationKind(entry)}</span>
                  </span>
                )}
                {entry.result?._type === 'skill_session' && (
                  <span title="Samtale med oppfølgingsspørsmål" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <ThreadIcon size={13} />{entry.turns || entry.result.turns?.length || 1}</span>
                )}
                <span>{relTime(entry.ts)}</span>
              </div>
            </button>
              <button disabled={locked} onClick={e => {
                e.stopPropagation()
                if (window.confirm(`Slette «${conversationTitle(entry)}» fra samtaleloggen? Dette kan ikke angres.`)) onDelete(entry.id)
              }} title="Slett samtale" aria-label={`Slett «${conversationTitle(entry)}»`}
                style={{
                  position: 'absolute', top: narrow ? 2 : 6, right: narrow ? 2 : 6,
                  width: narrow ? 40 : 18, height: narrow ? 40 : 18, padding: 0,
                  border: 'none', background: 'transparent', color: C.textFaint,
                  cursor: 'pointer', fontSize: 15, lineHeight: 1, borderRadius: 4,
                }}
                onMouseEnter={e => { e.currentTarget.style.color = C.danger }}
                onMouseLeave={e => { e.currentTarget.style.color = C.textFaint }}>×</button>
            </div>
          )
        })}
      </div>

      {history.length > 0 && (
        <div style={{ borderTop: `1px solid ${C.border}`, padding: '8px 12px' }}>
          <button onClick={onClear} disabled={locked} style={{
            width: '100%', padding: '7px 10px', minHeight: narrow ? 44 : undefined, borderRadius: 8, ...lockedWhile(locked),
            border: `1px solid ${C.border}`, background: C.bg, color: C.danger,
            cursor: 'pointer', fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
          }}>Tøm hele loggen</button>
        </div>
      )}
    </>
  )

  if (compact) {
    return <SideDrawer open={open} onClose={onToggle} label="Samtalelogg">{content}</SideDrawer>
  }
  return <aside style={{ ...frame, width: 280, overflow: 'hidden' }}>{content}</aside>
}
