import { InfoButton } from '../../components/InfoButton.jsx'
import { ADD_DOC_HELP } from '../../content/copy.js'
import { C } from '../../theme/theme.js'

// The panel's title, its help, and the close button (off while a job runs).
export function AdminViewHeader({ onBackToSearch, runningJob }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ fontSize: 20, fontWeight: 600, color: C.text }}>Administrer dokumentbank</div>
          <InfoButton
            title="Legge til et dokument"
            paragraphs={ADD_DOC_HELP.intro}
            steps={ADD_DOC_HELP.steps}
            footnote={ADD_DOC_HELP.footnote}
          />
        </div>
      </div>
      <button onClick={onBackToSearch} title="Lukk" aria-label="Lukk" disabled={!!runningJob} style={{
        border: `1px solid ${C.border}`, background: C.bg, color: C.textMute,
        borderRadius: 8, width: 28, height: 28, fontSize: 17, lineHeight: 1,
        flexShrink: 0, cursor: runningJob ? 'not-allowed' : 'pointer',
        opacity: runningJob ? 0.4 : 1,
      }}>×</button>
    </div>
  )
}
