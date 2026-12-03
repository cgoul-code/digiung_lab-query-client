import {
  skillMetaLine, skillResultToMarkdown, skillSessionToMarkdown, skillToMarkdown,
} from '../../lib/markdownExport.js'
import { describe, it, expect, vi, afterEach } from 'vitest'

const bankName = (n) => (n === 'ungdata' ? 'Ungdata-rapporter' : n)
const docHref = (src) => (src.doc_link ? `http://api.test${src.doc_link}` : '')

describe('skill Markdown export', () => {
  afterEach(() => vi.useRealTimers())
  const today = () => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-03-10T12:00:00Z')) }

  it('writes a meta line with bank label, filters and date', () => {
    today()
    const line = skillMetaLine({ skill_label: 'Oppsummer', index_name: 'ungdata', filters: { segment: ['Skole', 'Fritid'], foo: 'x' } }, bankName)
    expect(line).toBe('**Skill:** Oppsummer · **Dokumentbank:** Ungdata-rapporter · **Segment:** Skole, Fritid · **foo:** x · **Dato:** 2026-03-10')
  })

  it('lists sources with safe links and locators', () => {
    today()
    const md = skillResultToMarkdown({
      skill: 'oppsummer', question: ' Hva nå? ', answer: 'Svar [1] [2]',
      sources: [
        { n: 1, tittel: 'Rapport A', deep_link: 'https://a.no/r#page=2', filename: 'a.pdf', page_number: 2, publisert_av: 'NOVA' },
        { tittel: 'Rapport B', deep_link: 'javascript:alert(1)', doc_link: '/docs/b.docx', filename: 'b.docx', page_number: 4 },
      ],
    }, { bankName, docHref })
    expect(md.split('\n')).toEqual([
      '# Hva nå?', '',
      '**Skill:** oppsummer · **Dato:** 2026-03-10', '',
      'Svar [1] [2]', '',
      '## Kilder', '',
      '1. [Rapport A](https://a.no/r#page=2) (s. 2, NOVA)',
      '2. [Rapport B](http://api.test/docs/b.docx) (Seksjon 4)',
      '',
    ])
  })

  it('writes a samtale with one section per finished turn', () => {
    today()
    const md = skillSessionToMarkdown({
      skill: 's', turns: [
        { question: 'Første', answer: 'A' },
        { question: 'Venter', _loading: true },
        { question: 'Andre', answer: 'B', sources: [{ tittel: 'X' }] },
      ],
    }, { bankName, docHref })
    expect(md).toMatch(/^# Samtale: Første\n\n\*\*Skill:\*\* s · \*\*Dato:\*\* 2026-03-10\n/)
    expect(md).toContain('## Første\n\nA\n')
    expect(md).toContain('## Andre\n\nB\n\n**Kilder**\n\n1. X\n')
    expect(md).not.toContain('Venter')
  })

  it('writes a skill file with front matter', () => {
    expect(skillToMarkdown({ label: 'Navn\nher', description: 'Gjør ting', prompt: 'Les.', dialog: true }))
      .toBe('---\nname: Navn her\ndescription: Gjør ting\ntop_k: 10\ndialog: true\n---\n\nLes.\n')
  })
})
