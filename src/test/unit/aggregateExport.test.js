import { afterEach, describe, it, expect } from 'vitest'
import { aggregateResultToMarkdown } from '../../lib/aggregateExport.js'
import { aggregateResultEvent } from '../mocks/fixtures.js'
import { registerQueryTypes } from '../../lib/registry.js'

const ctx = { bankName: (n) => `Bank ${n}`, docHref: (s) => s.kilde_url || '' }

describe('aggregateResultToMarkdown', () => {
  it('writes the synthesis with sources, then the per-document analysis', () => {
    const md = aggregateResultToMarkdown({ ...aggregateResultEvent({ question: 'Skjermtid?' }) }, ctx)
    expect(md).toMatch(/^# Skjermtid\?\n\n\*\*Analyse:\*\* Fri dybdeanalyse · \*\*Dokumentbank:\*\* Bank ungdata · \*\*Dokumenter:\*\* 3, 2 med funn/)
    expect(md).toContain('## Funn på tvers av dokumentene\n\n### Økt skjermtid\n\nFlere rapporter peker på at skjermtiden øker.')
    expect(md).toContain('*Kilder:* Ungdata 2023 (s. 4)')
    expect(md).toContain('### [Ungdata 2024](https://example.org/ungdata-2024.pdf)\n\n- Økt skjermtid')
    expect(md).toContain('> s. 4: Flere oppgir at de er ensomme.')
  })

  it('without a synthesis only the per-document part is written, titled by the template', () => {
    const md = aggregateResultToMarkdown({ ...aggregateResultEvent(), question: '', aggregated: false, query_type: 'problems', problems: [] }, ctx)
    expect(md).toMatch(/^# Problemer\n/)
    expect(md).not.toContain('Funn på tvers')
    expect(md).toContain('## Analyse per dokument')
  })

  afterEach(() => registerQueryTypes({}))

  it('dates the analysis by when it ran, not when it is copied (review D #9)', () => {
    const md = aggregateResultToMarkdown({ ...aggregateResultEvent(), _finished_at: Date.UTC(2024, 4, 17, 12) }, ctx)
    expect(md).toContain('**Dato:** 2024-05-17')
  })

  it('escapes link text and urls, and keeps model text on one line', () => {
    const evt = aggregateResultEvent()
    evt.per_doc_findings = [{
      tittel: 'Rapport [utkast]', kilde_url: 'https://example.org/a (1).pdf', findings: ['- linje\nto'], chunks: [],
    }]
    evt.findings = [{ label: '# Overskrift\nmed linjeskift', description: 'Tekst', sources: [] }]
    const md = aggregateResultToMarkdown(evt, ctx)
    expect(md).toContain('### [Rapport \\[utkast\\]](https://example.org/a%20%281%29.pdf)')
    expect(md).toContain('- \\- linje to')
    expect(md).toContain('### \\# Overskrift med linjeskift')
  })

  it('writes the lead fields before the findings and the rest after, like the report', () => {
    registerQueryTypes({ tst: {
      custom: true, structured: true, label: 'Test',
      agg_top_fields: [{ key: 'sammendrag', label: 'Sammendrag', lead: true }, { key: 'anbefalinger', label: 'Anbefalinger' }],
    } })
    const md = aggregateResultToMarkdown({ ...aggregateResultEvent(), query_type: 'tst', sammendrag: ['Kort'], anbefalinger: ['Gjør noe'] }, ctx)
    const lead = md.indexOf('**Sammendrag:**')
    const items = md.indexOf('## Funn på tvers')
    const tail = md.indexOf('**Anbefalinger:**')
    expect(lead).toBeGreaterThan(-1)
    expect(lead).toBeLessThan(items)
    expect(items).toBeLessThan(tail)
  })
})
