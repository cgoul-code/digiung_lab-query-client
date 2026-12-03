import { InfoButton } from '../../components/InfoButton.jsx'
import { PanelCloseButton } from '../../components/PanelCloseButton.jsx'
import { ADD_DOC_HELP } from '../../content/copy.js'
import { useNarrow } from '../../hooks/useMediaQuery.js'
import { C } from '../../theme/theme.js'

// The panel's title, its help, and the close button (off while a job runs).
export function AdminViewHeader({ onBackToSearch, runningJob }) {
  const narrow = useNarrow()
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: narrow ? 'nowrap' : 'wrap', gap: 10 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ fontSize: narrow ? 18 : 20, fontWeight: 600, color: C.text }}>Administrer dokumentbank</div>
          <InfoButton
            title="Legge til et dokument"
            paragraphs={ADD_DOC_HELP.intro}
            steps={ADD_DOC_HELP.steps}
            footnote={ADD_DOC_HELP.footnote}
          />
        </div>
      </div>
      <PanelCloseButton onClick={onBackToSearch} disabled={!!runningJob} />
    </div>
  )
}
