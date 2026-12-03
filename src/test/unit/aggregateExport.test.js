import { describe, it, expect } from 'vitest'
import { aggregateResultToMarkdown } from '../../lib/aggregateExport.js'
import { aggregateResultEvent } from '../mocks/fixtures.js'

const ctx = { bankName: (n) => `Bank ${n}`, docHref: (s) => s.kilde_url || '' }

describe('aggregateResultToMarkdown', () => {
  it('writes the synthesis with sources, then the per-document analysis', () => {
    const md = aggregateResultToMarkdown({ ...aggregateResultEvent({ question: 'Skjermtid?' }) }, ctx)
    expect(md).toMatch(/^# Skjermtid\?\n\n\*\*Analyse:\*\* Fri analyse · \*\*Dokumentbank:\*\* Bank ungdata · \*\*Dokumenter:\*\* 3, 2 med funn/)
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
})
