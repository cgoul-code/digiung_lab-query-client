import { describe, it, expect } from 'vitest'
import {
  ARTIFACT_CSP, ARTIFACT_RESIZE, artifactSrcDoc, splitArtifact, withSources,
} from '../../lib/artifact.js'

describe('splitArtifact', () => {
  it('finds a fenced html block', () => {
    expect(splitArtifact('Før\n```html\n<div>hei</div>\n```\nEtter')).toEqual({ before: 'Før', html: '<div>hei</div>', after: 'Etter' })
  })
  it('finds a bare document after an «html» line', () => {
    const r = splitArtifact('Her:\nhtml\n<!doctype html><html><body>x</body></html>\n```')
    expect(r).toEqual({ before: 'Her:', html: '<!doctype html><html><body>x</body></html>', after: '' })
  })
  it('leaves plain Markdown alone', () => {
    expect(splitArtifact('```html\nbare tekst\n```')).toBeNull()
    expect(splitArtifact('# Bare Markdown')).toBeNull()
  })
})

describe('artifactSrcDoc', () => {
  it('wraps a fragment with the CSP and the resize script', () => {
    const doc = artifactSrcDoc('<p>x</p>')
    expect(doc.startsWith(`<!doctype html><html><head><meta charset="utf-8">${ARTIFACT_CSP}</head><body><p>x</p>`)).toBe(true)
    expect(doc.endsWith(`${ARTIFACT_RESIZE}</body></html>`)).toBe(true)
  })
  it('puts the CSP first in an existing head', () => {
    const doc = artifactSrcDoc('<html><head><title>t</title></head><body></body></html>')
    expect(doc).toContain(`<head>${ARTIFACT_CSP}<title>`)
  })
})

describe('withSources', () => {
  const sources = [
    { n: 1, tittel: 'Rapport A', deep_link: 'https://a.no/a', filename: 'a.pdf', page_number: 3 },
    { n: 2, tittel: 'Rapport B', doc_link: '/d/b', deep_link: 'javascript:x' },
  ]
  const docHref = (s) => (s.doc_link ? `http://api.test${s.doc_link}` : '')

  it('links known citations and appends the source list', () => {
    const out = withSources('<p>Funn [1, 2] og [9]</p><a href="#">[1]</a>', sources, docHref)
    const doc = new DOMParser().parseFromString(out, 'text/html')
    const p = doc.querySelector('p')
    expect([...p.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['#kilde-1', '#kilde-2'])
    expect(p.textContent).toBe('Funn [1, 2] og [9]')
    const items = [...doc.querySelectorAll('section.kilder li')]
    expect(items.map(li => li.id)).toEqual(['kilde-1', 'kilde-2'])
    expect(items[0].querySelector('a').href).toBe('https://a.no/a')
    expect(items[0].textContent).toBe('Rapport A (s. 3)')
    expect(items[1].querySelector('a').href).toBe('http://api.test/d/b')
    expect(doc.querySelector('summary').textContent).toBe('Kilder (2)')
    expect(doc.querySelector('meta[charset]')).not.toBeNull()
  })

  it('leaves the page alone without sources or with its own list', () => {
    expect(withSources('<p>x</p>', [], docHref)).toBe('<p>x</p>')
    const own = '<section class="kilder"></section>'
    expect(withSources(own, sources, docHref)).toBe(own)
  })
})
