// The UI is Norwegian; screen readers and hyphenation follow <html lang>.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'

describe('index.html', () => {
  it('declares Norwegian', () => {
    // Vitest runs from the project root.
    const html = readFileSync(resolve(globalThis.process.cwd(), 'index.html'), 'utf8')
    expect(html).toMatch(/<html lang="no">/)
  })

  it('lets phones lay out around the notch and the on-screen keyboard', () => {
    const html = readFileSync(resolve(globalThis.process.cwd(), 'index.html'), 'utf8')
    const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)[1]
    expect(viewport).toContain('viewport-fit=cover')
    expect(viewport).toContain('interactive-widget=resizes-content')
  })
})
