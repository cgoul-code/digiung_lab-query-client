import { EXAMPLE_QUESTIONS } from '../content/examples.js'
import { BUILTIN_QUERY_TYPES } from '../content/queryTypes.js'

// The live list: built-ins plus whatever has been defined on the server. Kept as
// a mutated module array — the same trick the theme object C uses — so the many
// call sites that read it during render pick up additions without every one of
// them having to take a new prop.
export const QUERY_TYPES = [...BUILTIN_QUERY_TYPES]

// Every analysetype's server-side config, keyed by analysetype. Structured types
// declare the JSON they ask for — which headings to draw, and in what order —
// so the result views read this rather than naming any template's fields
// themselves. Mutated in place for the same reason QUERY_TYPES is.
export const QUERY_TYPE_DEFS = {}

export function registerQueryTypes(defs) {
  const custom = Object.entries(defs || {})
    .filter(([, cfg]) => cfg && cfg.custom)
    .map(([key, cfg]) => ({
      key,
      label: cfg.label || key,
      description: cfg.description || '',
      custom: true,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'no'))
  QUERY_TYPES.length = 0
  QUERY_TYPES.push(...BUILTIN_QUERY_TYPES, ...custom)

  for (const k of Object.keys(QUERY_TYPE_DEFS)) delete QUERY_TYPE_DEFS[k]
  Object.assign(QUERY_TYPE_DEFS, defs || {})
}

// What a person reads for an analysetype: its display name, or the key when
// nothing better is known (a template that has since been deleted).
export function queryTypeLabel(key) {
  return QUERY_TYPES.find(q => q.key === key)?.label
    || BUILTIN_QUERY_TYPES.find(q => q.key === key)?.label
    || key || ''
}

// The client's own name and description for a built-in template; the server
// sends those without either.
export function builtinQueryType(key) {
  return BUILTIN_QUERY_TYPES.find(q => q.key === key) || null
}

// The declared shape of an analysetype's answer. An unstructured type — and one
// whose definition hasn't loaded yet — has none, and the plain finding list is
// what gets drawn.
export function specFor(queryType) {
  const cfg = QUERY_TYPE_DEFS[queryType]
  if (!cfg?.structured) return null
  const fields = (k) => (cfg[k] || []).filter(f => f && f.key && f.label)
  return {
    docNotes:      fields('doc_notes'),
    docFields:     fields('doc_fields'),
    itemFields:    fields('agg_item_fields'),
    topFields:     fields('agg_top_fields'),
    // What one entry in the synthesis is called, for the count above the result.
    itemsLabel:    cfg.agg_items_label || 'funn',
  }
}

// Which analysetyper a dokumentbank offers: the list saved for it
// (server-side as { indexName: [keys] }), or all of them when it has none.
export function queryTypesForIndex(indexName, overrideMap) {
  const keys = overrideMap?.[indexName]
  if (Array.isArray(keys)) {
    const wanted = new Set(keys)
    const picked = QUERY_TYPES.filter(qt => wanted.has(qt.key))
    // Never leave an index with no analysetype to run.
    return picked.length ? picked : QUERY_TYPES.filter(qt => qt.key === 'free')
  }
  return [...QUERY_TYPES]
}

// What a new dokumentbank starts out offering: everything, to be narrowed in
// the create dialog.
export function defaultQueryTypeKeys() {
  return QUERY_TYPES.map(qt => qt.key)
}

// Whether a run of this analysetype needs a question typed in. «Fri dybdeanalyse»
// has nothing else to go on, and neither has a template made here without a
// standard question; the built-ins fall back to their own standard question.
export function needsQuestion(queryType) {
  if (queryType === 'free') return true
  const cfg = QUERY_TYPE_DEFS[queryType]
  return !!cfg?.custom && !String(cfg.default_question || '').trim()
}

// query_type values that produce the structured analysekjede output.
export const STRUCTURED_OUTPUT_KEYS = {
  problems: 'problems', moments: 'moments', personas: 'personas',
  free: 'findings', strategisk_risiko: 'risikoomrader', who_kode: 'findings',
}
// Anything defined at runtime runs on the free-analysis machinery.
export function outputKeyFor(queryType) {
  return STRUCTURED_OUTPUT_KEYS[queryType] || 'findings'
}

// Questions stored on the server, keyed by bank. Mutated like the theme object
// C, so the many read sites pick up the loaded set without threading a prop.
export const STORED_EXAMPLES = {}

export function registerExampleQuestions(map) {
  for (const k of Object.keys(STORED_EXAMPLES)) delete STORED_EXAMPLES[k]
  Object.assign(STORED_EXAMPLES, map || {})
}

export function examplesFor(indexName) {
  const stored = STORED_EXAMPLES[indexName]
  if (Array.isArray(stored) && stored.length) return stored
  return EXAMPLE_QUESTIONS[indexName] || EXAMPLE_QUESTIONS._default
}
