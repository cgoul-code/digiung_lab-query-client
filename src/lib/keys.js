export function entryKey(entry) { return entry.url || entry.filnavn || '' }
export function entrySource(entry) {
  if (entry.url) return entry.url
  if (entry.filnavn) return entry.filnavn.split(/[\\/]/).pop()
  return '—'
}

// A bank's storage key from the name the user typed: kept as typed when it is
// already a valid key, otherwise lower-cased with æ/ø/å spelled out, other
// accents stripped and anything else collapsed to "_".
export function bankKeyFromLabel(label) {
  if (/^[A-Za-z0-9_-]+$/.test(label)) return label
  return label.toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'aa')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

// A JSON key suggested from the heading, so nobody has to invent one: Norwegian
// letters folded the way the existing field keys already spell them.
export function slugKey(label) {
  return (label || '')
    .toLowerCase()
    .replace(/[æ]/g, 'ae').replace(/[ø]/g, 'o').replace(/[å]/g, 'a')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
}

// Names the answer format already uses for something else; the server refuses
// them as field names.
export const RESERVED_KEYS = new Set(['relevant', 'label', 'beskrivelse', 'sources', 'temaer'])

// The JSON name for a heading: valid, not reserved, and not already taken —
// neither in this list nor in the one it shares the answer with.
export function uniqueKey(label, taken) {
  const base = slugKey(label)
  const stem = base.length >= 2 ? base : 'felt'
  let key = stem
  for (let n = 2; taken.has(key) || RESERVED_KEYS.has(key); n++) {
    key = `${stem.slice(0, 36)}_${n}`
  }
  return key
}
