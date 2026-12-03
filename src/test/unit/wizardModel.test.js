import { AGG_RULES } from '../../content/templateWizard.js'
import { adoptRows, adoptWizard, rulesFromKeys } from '../../features/admin-templates/wizardModel.js'
import { describe, it, expect } from 'vitest'

describe('wizard model', () => {
  it('seeds rules from ticked keys', () => {
    const rules = rulesFromKeys(['kilder'])
    expect(rules).toHaveLength(AGG_RULES.length)
    expect(rules.filter(r => r.on).map(r => r.text)).toEqual([AGG_RULES.find(r => r.key === 'kilder').text])
  })

  it('marks rows that arrive with a key', () => {
    expect(adoptRows([{ key: 'a' }, { key: ' ' }])).toEqual([
      { key: 'a', keyTouched: true }, { key: ' ', keyTouched: false },
    ])
    expect(adoptRows(undefined)).toEqual([])
  })

  it('opens a new wizard with the default rules and no legacy keys', () => {
    const w = adoptWizard(null)
    expect(w).not.toHaveProperty('agg_regler')
    expect(w).not.toHaveProperty('agg_instruksjon')
    expect(w.agg_begreper).toBe(true)
    expect(w.agg_rules.filter(r => r.on)).toHaveLength(4)
  })

  it('reopens a template saved before the summary had parts', () => {
    const w = adoptWizard({ agg_instruksjon: 'Slå sammen.', doc_fields: [{ key: 'x', label: 'X' }] })
    expect(w.agg_oppdrag).toBe('Slå sammen.')
    expect(w.agg_svarstil_lik).toBe(false)
    expect(w.agg_rules.every(r => !r.on)).toBe(true)
    expect(w.agg_begreper).toBe(false)
    expect(w.doc_fields).toEqual([{ key: 'x', label: 'X', keyTouched: true }])
  })

  it('keeps editable rules and the begreper flag as saved', () => {
    const w = adoptWizard({ agg_oppdrag: 'O', agg_rules: [{ text: 'R', on: false }, { text: 'S' }], agg_begreper: 0 })
    expect(w.agg_rules).toEqual([{ text: 'R', on: false }, { text: 'S', on: true }])
    expect(w.agg_begreper).toBe(false)
  })
})
