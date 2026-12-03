import { LoadingDots } from '../../components/LoadingDots.jsx'
import { btn } from '../../theme/styles.js'

// «Legg til dokument(er)», which opens the file picker straight away, and
// «Fra andre dokumentbanker».
export function AddDocumentButtons({ addFilesRef, setPicking, setPendingFiles, setPickSeq, setAdding, picking, indexName, setSeedOpen }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
      <input
        ref={addFilesRef}
        type="file"
        multiple
        accept=".pdf,.docx,.pptx,.ppt"
        style={{ display: 'none' }}
        onChange={e => {
          const picked = Array.from(e.target.files || [])
          e.target.value = ''
          setPicking(false)
          if (picked.length) {
            setPendingFiles(picked)
            setPickSeq(n => n + 1)
            setAdding(true)
          }
        }}
        onCancel={() => setPicking(false)}
      />
      <button
        onClick={() => { setPicking(true); addFilesRef.current?.click() }}
        disabled={picking || !indexName}
        style={{
          ...btn.primary,
          ...(picking ? { opacity: 0.7, cursor: 'wait' } : {}),
          ...(!indexName ? { opacity: 0.5, cursor: 'not-allowed' } : {}),
        }}>
        {picking ? <>Åpner filvelger<LoadingDots /></> : '+ Legg til dokument(er)'}
      </button>
      <button
        onClick={() => setSeedOpen(true)}
        disabled={!indexName}
        title="Hent inn dokumenter som allerede finnes i andre dokumentbanker"
        style={{ ...btn.ghost, ...(indexName ? {} : { opacity: 0.5, cursor: 'not-allowed' }) }}>
        + Fra andre dokumentbanker
      </button>
    </div>
  )
}
