import { describe, it, expect } from 'vitest'
import { buildListTree, citeNumbers, INLINE_MD, parseMarkdown } from '../../lib/markdown.js'

describe('parseMarkdown', () => {
  it('reads headings and joins paragraph lines', () => {
    expect(parseMarkdown('## Tittel\nen linje\nto linjer\n\nnytt avsnitt')).toEqual([
      { t: 'h', level: 2, text: 'Tittel' },
      { t: 'p', text: 'en linje to linjer' },
      { t: 'p', text: 'nytt avsnitt' },
    ])
  })

  it('nests lists by indent and keeps a list across blank lines', () => {
    const [list, ...rest] = parseMarkdown('- a\n  - a1\n    fortsatt\n\n- b\n1. en\ntekst')
    expect(list.t).toBe('list')
    expect(list.nodes).toEqual([
      { kind: 'ul', text: 'a', children: [{ kind: 'ul', text: 'a1 fortsatt', children: [] }] },
      { kind: 'ul', text: 'b', children: [] },
      { kind: 'ol', text: 'en', children: [] },
    ])
    expect(rest).toEqual([{ t: 'p', text: 'tekst' }])
  })

  it('reads a table with and without a head row', () => {
    expect(parseMarkdown('| A | B |\n|---|:--:|\n| 1 | 2 |')).toEqual([
      { t: 'table', head: ['A', 'B'], rows: [['1', '2']] },
    ])
    expect(parseMarkdown('| 1 | 2 |\n| 3 | 4 |')).toEqual([
      { t: 'table', head: null, rows: [['1', '2'], ['3', '4']] },
    ])
  })

  it('takes nothing as no blocks', () => {
    expect(parseMarkdown(null)).toEqual([])
  })
})

describe('buildListTree', () => {
  it('pops back out to a shallower indent', () => {
    const tree = buildListTree([
      { kind: 'ul', text: 'a', indent: 0 },
      { kind: 'ul', text: 'b', indent: 2 },
      { kind: 'ul', text: 'c', indent: 0 },
    ])
    expect(tree.map(n => [n.text, n.children.length])).toEqual([['a', 1], ['c', 0]])
  })
})

describe('INLINE_MD', () => {
  it('splits out bold, italics, code and citations', () => {
    const parts = 'Se **dette** og *det* i `kode` [1, 2]'.split(INLINE_MD).filter(Boolean)
    expect(parts).toEqual(['Se ', '**dette**', ' og ', '*det*', ' i ', '`kode`', ' ', '[1, 2]'])
  })
})

describe('citeNumbers', () => {
  it('reads single numbers, lists and spelled-out ranges', () => {
    expect(citeNumbers('[3]')).toEqual([3])
    expect(citeNumbers('[1, 4]')).toEqual([1, 4])
    expect(citeNumbers('[2–4]')).toEqual([2, 3, 4])
    expect(citeNumbers('[1, 3-4]')).toEqual([1, 3, 4])
  })
})
