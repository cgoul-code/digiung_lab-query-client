// Documents the folder import will pick up; anything else in the folder is left
// alone. Matches what the single-document form accepts.
export const IMPORTABLE_EXT = /\.(pdf|docx|pptx|ppt)$/i

// Readable working title from a filename, so an imported row is never blank
// even when metadata derivation is off or fails.
export function titleFromFilename(name) {
  return name
    .replace(IMPORTABLE_EXT, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Whatever the picker returns becomes one batch — a single document takes the
// same route as fifty, so the flow doesn't change shape with the file count.
export function classifyPick(fileList) {
  const all = Array.from(fileList || [])
  const files = all.filter(f => IMPORTABLE_EXT.test(f.name))
  return {
    files,
    scanned: all.length,
    unsupported: all.length - files.length,
    err: all.length && !files.length ? 'Fant ingen PDF-, DOCX- eller PPTX-filer i valget.' : '',
  }
}
