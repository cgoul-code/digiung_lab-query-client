import { useBankName, useDocHref } from '../../../app/contexts.js'
import { DismissResult } from '../../../components/DismissResult.jsx'
import { Figure } from '../../../components/Figure.jsx'
import { ProgressBar } from '../../../components/ProgressBar.jsx'
import { Tag } from '../../../components/Tag.jsx'
import { useNarrow } from '../../../hooks/useMediaQuery.js'
import { aggregateResultToMarkdown } from '../../../lib/aggregateExport.js'
import { mdSlug } from '../../../lib/format.js'
import { outputKeyFor, QUERY_TYPES, specFor } from '../../../lib/registry.js'
import { C, card, metaLabel } from '../../../theme/theme.js'
import { AggregateItem } from './AggregateItem.jsx'
import { FindingsBreakdown } from './FindingsBreakdown.jsx'
import { FindingSource } from './FindingSource.jsx'
import { MdExportButtons } from '../skill/MdExportButtons.jsx'
import { LabeledList } from './LabeledList.jsx'
import { ReportDownloads } from './ReportDownloads.jsx'
import { StructuredDocAnalysis } from './StructuredDocAnalysis.jsx'
import { StructuredItem } from './StructuredItem.jsx'
import { tintFor } from './tint.js'

export function AggregateResultCard({ data, onDismiss }) {
  const narrow = useNarrow()
  const bankName = useBankName()
  const docHref = useDocHref()
  const qt = QUERY_TYPES.find(q => q.key === data.query_type)
    || { key: data.query_type, label: data.query_type || 'Analyse' }
  const items = data[outputKeyFor(data.query_type)] || []
  const isLoading = data._loading
  // Structured templates answer in a shape they declare; everything else in the
  // flat finding list. The spec is what tells the two apart.
  const spec = specFor(data.query_type)
  const perDoc = data.per_doc_findings || []
  const sectionHeading = { fontSize: 14, fontWeight: 500, color: C.text, margin: '4px 0 2px' }
  return (
    <div style={{ ...card, padding: narrow ? '1rem' : '1.25rem 1.5rem', marginBottom: '0.875rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <span style={{ ...metaLabel }}>Aggregert analyse</span>
        {data.index_name && <Tag tone="accent">{bankName(data.index_name)}</Tag>}
        <Tag tone="neutral">{qt.label}</Tag>
        {isLoading && <span style={{ fontSize: 12, color: C.accent, fontWeight: 500 }}>kjører…</span>}
        {!isLoading && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
            {!data._error && !data._cancelled && <MdExportButtons what="analysen"
              makeText={() => aggregateResultToMarkdown(data, { bankName, docHref })}
              filename={() => `${data.query_type || 'analyse'}-${mdSlug(data.question || qt.label)}.md`} />}
            <DismissResult onDismiss={onDismiss} />
          </div>
        )}
      </div>
      <div style={{ fontSize: 17, fontWeight: 600, color: C.text, marginBottom: 12, lineHeight: 1.4 }}>{data.question}</div>
      {isLoading && (
        <ProgressBar index={data._docIndex ?? 0} total={data._docTotal ?? 0}
          tittel={data._docTittel} nodeMessage={data._nodeMessage} />
      )}
      {!isLoading && data._error && (
        <div role="alert" style={{ fontSize: 14, color: C.danger }}>
          {data._error === true ? 'Analysen feilet.' : data._error}
        </div>
      )}
      {!isLoading && !data._error && (
        <div style={{ display: 'flex', gap: 32, marginBottom: 20, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Figure value={data.documents_visited} label="dokumenter besøkt" accent />
          <Figure value={data.documents_with_findings} label="med funn" />
          {data.aggregated === false
            ? <div style={{ fontSize: 12, color: C.textMute, paddingBottom: 2 }}>analyse per dokument</div>
            : <Figure value={items.length} label={spec ? spec.itemsLabel : qt.label.toLowerCase()} />}
        </div>
      )}

      {!isLoading && !data._error && spec && (() => {
        const leadTop = spec.topFields.filter(f => f.lead)
        const tailTop = spec.topFields.filter(f => !f.lead)
        const hasTop  = spec.topFields.some(f => (data[f.key] || []).length > 0)
        return (
          <>
            {data.aggregated && (items.length > 0 || hasTop) && (
              <div style={{ marginBottom: 18 }}>
                <div style={sectionHeading}>Syntese på tvers av dokumentene</div>
                {leadTop.map(f => <LabeledList key={f.key} label={f.label} values={data[f.key]} tint={tintFor(f)} />)}
                {items.map((item, i) => <StructuredItem key={i} item={item} fields={spec.itemFields} />)}
                <div style={{ marginTop: 12 }}>
                  {tailTop.map(f => <LabeledList key={f.key} label={f.label} values={data[f.key]} tint={tintFor(f)} />)}
                </div>
              </div>
            )}
            {data.aggregated
              ? <FindingsBreakdown items={items} perDoc={perDoc} spec={spec} />
              : (
                <>
                  <div style={sectionHeading}>Analyse per dokument</div>
                  {perDoc.length === 0
                    ? <div style={{ fontSize: 14, color: C.textFaint, padding: '0.5rem 0' }}>Ingen dokumenter ga funn.</div>
                    : perDoc.map((entry, i) => <StructuredDocAnalysis key={i} entry={entry} spec={spec} />)}
                </>
              )}
          </>
        )
      })()}

      {!isLoading && !data._error && !spec && (
        data.aggregated === false ? (
          // No synthesis ran, so there are no findings to group documents under.
          <>
            <div style={sectionHeading}>Analyse per dokument</div>
            {perDoc.length === 0
              ? <div style={{ fontSize: 14, color: C.textFaint, padding: '0.5rem 0' }}>Ingen dokumenter ga funn.</div>
              : perDoc.map((entry, i) => (
                  <FindingSource key={i} source={{ tittel: entry.tittel || entry.filename }} entry={entry} />
                ))}
          </>
        ) : (
          <>
            {items.length === 0
              ? <div style={{ fontSize: 14, color: C.textFaint, padding: '0.5rem 0' }}>Ingen funn ble aggregert.</div>
              : items.map((item, i) => <AggregateItem key={i} item={item} queryType={data.query_type} />)}
            {perDoc.length > 0 && <FindingsBreakdown items={items} perDoc={perDoc} />}
          </>
        )
      )}
      {!isLoading && !data._error && !data._cancelled && (
        <ReportDownloads jobId={data._job_id} jobServer={data._server} finishedAt={data._finished_at} question={data.question} />
      )}
    </div>
  )
}
