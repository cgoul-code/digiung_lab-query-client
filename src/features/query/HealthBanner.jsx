import { useBankName } from '../../app/contexts.js'
import { CheckIcon, CloseIcon } from '../../components/icons.jsx'
import { bankProgress } from '../../lib/health.js'
import { C, card } from '../../theme/theme.js'

// Shown until every dokumentbank is loaded on the server: analysis is blocked
// until then. While the banks load it shows how far the server has come; an
// unreachable server is the one message on screen and the rest of the page
// hides what it would have loaded.
export function HealthBanner({ health }) {
  if (health.state === 'ready') return null
  const unreachable = health.state === 'unreachable'
  const bad = health.state === 'error' || unreachable
  const progress = bankProgress(health)
  const loadingBanks = health.state === 'loading' && progress.total > 0
  return (
    <div role={bad ? 'alert' : 'status'} style={{
      ...card, padding: '0.9rem 1.25rem', marginBottom: 16,
      border: `1px solid ${bad ? C.danger : C.borderHi}`,
      background: bad ? C.dangerBg : C.accentBg,
    }}>
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4,
        color: bad ? C.danger : C.text, fontVariantNumeric: 'tabular-nums' }}>
        {health.state === 'error' ? 'Serveren er ikke klar'
          : unreachable
            ? (health.wrongServer ? 'Adressen er ikke DokumentLab-serveren' : 'Får ikke kontakt med serveren')
          : health.state === 'connecting' ? 'Serveren starter opp…'
          : loadingBanks ? `Laster dokumentbanker: ${progress.done} av ${progress.total}`
          : 'Laster inn dokumentbanker…'}
      </div>
      <div style={{ fontSize: 13, color: C.textMute, overflowWrap: 'break-word' }}>
        {loadingBanks
          ? 'Analyse kan kjøres når alle dokumentbankene er lastet inn.'
          : health.message || (health.state === 'error'
            ? 'Kunne ikke laste alle dokumentbankene.'
            : 'Venter på at alle dokumentbanker er lastet inn før analyse kan kjøres.')}
      </div>
      {!unreachable && (progress.total > 0
        ? <BankProgress progress={progress} />
        : health.state !== 'error' && <LoadingTrack />)}
    </div>
  )
}

const track = { height: 6, borderRadius: 99, background: C.border, overflow: 'hidden', marginTop: 10 }

// The server has not said which banks it loads yet: something is happening,
// but not how much is left.
function LoadingTrack() {
  return (
    <div role="progressbar" aria-label="Laster dokumentbanker" aria-valuetext="Starter opp"
      className="health-bar-indeterminate" style={{ ...track, color: C.accent }} />
  )
}

function BankProgress({ progress }) {
  const bankName = useBankName()
  const { banks, total, done, failed, current } = progress
  const text = `${done} av ${total} dokumentbanker lastet${failed ? `, ${failed} feilet` : ''}`
  return (
    <>
      <div role="progressbar" aria-label="Laster dokumentbanker"
        aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={text}
        style={{ ...track, display: 'flex' }}>
        <div className="health-bar-fill" style={{ background: C.accent, width: `${(done / total) * 100}%` }} />
        {failed > 0 && <div className="health-bar-fill" style={{ background: C.danger, width: `${(failed / total) * 100}%` }} />}
      </div>
      {current && (
        <div style={{ fontSize: 12, color: C.textMute, marginTop: 8 }}>
          Laster nå: <span style={{ fontWeight: 500, color: C.text }}>{bankName(current)}</span>
        </div>
      )}
      <ul aria-label="Dokumentbanker" style={{ listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
        {banks.map(b => <BankChip key={b.name} bank={b} label={bankName(b.name)} />)}
      </ul>
    </>
  )
}

const CHIP_STATUS = {
  loaded:  { text: 'lastet',      title: 'Lastet' },
  loading: { text: 'laster',      title: 'Lastes nå' },
  pending: { text: 'venter',      title: 'Venter' },
  failed:  { text: 'feilet',      title: 'Feilet' },
}

function BankChip({ bank, label }) {
  const { status, error } = bank
  const tone = status === 'loaded' ? { color: C.success, bg: C.successBg, border: 'transparent' }
    : status === 'failed' ? { color: C.danger, bg: C.surface, border: C.danger }
    : status === 'loading' ? { color: C.accent, bg: C.surface, border: C.accent }
    : { color: C.textFaint, bg: 'transparent', border: C.borderHi }
  return (
    <li data-status={status} title={error ? `${CHIP_STATUS[status].title}: ${error}` : CHIP_STATUS[status].title} style={{
      position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 5, maxWidth: '100%',
      padding: '2px 8px', borderRadius: 99, fontSize: 12, fontWeight: 500,
      color: tone.color, background: tone.bg, border: `1px solid ${tone.border}`,
    }}>
      {status === 'loaded' ? <CheckIcon size={12} />
        : status === 'failed' ? <CloseIcon size={12} />
        : <span aria-hidden="true" className={status === 'loading' ? 'health-pulse' : undefined} style={{
            width: 7, height: 7, borderRadius: 99, flexShrink: 0,
            background: status === 'loading' ? C.accent : 'transparent',
            border: `1px solid ${status === 'loading' ? C.accent : C.borderHi}`,
          }} />}
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>
        {' '}({CHIP_STATUS[status].text})
      </span>
    </li>
  )
}
