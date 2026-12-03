import { describe, it, expect } from 'vitest'
import { classifyPick, titleFromFilename } from '../../lib/files.js'

describe('titleFromFilename', () => {
  it('drops the extension and underscores', () => {
    expect(titleFromFilename('Ungdata_rapport__2024.pdf')).toBe('Ungdata rapport 2024')
  })
})

describe('classifyPick', () => {
  it('keeps importable files and counts the rest', () => {
    const r = classifyPick([{ name: 'a.pdf' }, { name: 'b.txt' }, { name: 'c.PPTX' }])
    expect(r.files.map(f => f.name)).toEqual(['a.pdf', 'c.PPTX'])
    expect(r).toMatchObject({ scanned: 3, unsupported: 1, err: '' })
  })
  it('explains a pick with nothing to import', () => {
    expect(classifyPick([{ name: 'b.txt' }]).err).toMatch(/Fant ingen/)
    expect(classifyPick(null)).toMatchObject({ files: [], scanned: 0, err: '' })
  })
})
