import { AGG_RULES, EMPTY_WIZARD } from '../../content/templateWizard.js'

// Rules are editable free text ({text, on}). Seed the list from the built-in
// defaults for a set of ticked keys — used for new templates and to reopen
// older ones saved before the rules became editable.
export function rulesFromKeys(keys) {
  const on = new Set(keys || [])
  return AGG_RULES.map(r => ({ text: r.text, on: on.has(r.key) }))
}

// A row that arrives with a key keeps it: the key is what a stored answer is
// filed under, so editing the heading afterwards must not quietly rename it.
export function adoptRows(rows) {
  return (rows || []).map(r => ({ ...r, keyTouched: !!(r.key || '').trim() }))
}

export function adoptWizard(w) {
  const next = { ...EMPTY_WIZARD, ...(w || {}) }
  // Written before the summary had parts: the free text becomes the task and
  // nothing is added around it, so reopening doesn't change the instruction.
  if (w && w.agg_oppdrag == null) {
    next.agg_oppdrag = w.agg_instruksjon || ''
    next.agg_regler = []
    next.agg_svarstil_lik = false
  }
  delete next.agg_instruksjon
  // Rules became editable free text ({text, on}). Reopen the list from the new
  // shape when present, otherwise seed it from the old ticked keys. `begreper`
  // (carry concept definitions into the synthesis) is now its own flag.
  const agg_rules = Array.isArray(w?.agg_rules)
    ? w.agg_rules.map(r => ({ text: r.text || '', on: r.on !== false }))
    : rulesFromKeys(next.agg_regler)
  const agg_begreper = (w && 'agg_begreper' in w)
    ? !!w.agg_begreper
    : (next.agg_regler || []).includes('begreper')
  const { agg_regler: _agg_regler, ...rest } = next  // drop legacy keys from state
  return {
    ...rest,
    agg_rules,
    agg_begreper,
    begreper: [...(w?.begreper || [])],
    doc_fields: adoptRows(w?.doc_fields),
    doc_notes: adoptRows(w?.doc_notes),
    agg_item_fields: adoptRows(w?.agg_item_fields),
    agg_top_fields: adoptRows(w?.agg_top_fields),
  }
}
