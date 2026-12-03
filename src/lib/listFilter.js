// Its own value, so «alt uten kategori» is something you can actually ask for.
export const BLANK_VALUE = '\u0000tom'

// One column's filter against one document. Empty means the column asks nothing.
export function listFilterMatch(entry, f, want) {
  if (!want) return true
  if (f.kind === 'text') {
    return String(entry?.[f.key] || '').toLowerCase().includes(want.toLowerCase())
  }
  if (f.kind === 'source') {
    return (entry?.url ? 'url' : 'fil') === want
  }
  const v = entry?.[f.key]
  const blank = v == null || String(v).trim() === ''
  return want === BLANK_VALUE ? blank : (!blank && String(v).trim() === want)
}
