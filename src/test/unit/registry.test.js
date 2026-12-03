import { describe, it, expect, afterEach } from 'vitest'
import { BUILTIN_QUERY_TYPES } from '../../content/queryTypes.js'
import { EXAMPLE_QUESTIONS } from '../../content/examples.js'
import {
  QUERY_TYPES, QUERY_TYPE_DEFS, defaultQueryTypeKeys, examplesFor, outputKeyFor,
  queryTypesForIndex, registerExampleQuestions, registerQueryTypes, specFor,
} from '../../lib/registry.js'
import { conversationTitle } from '../../lib/history.js'

describe('query type registry', () => {
  afterEach(() => registerQueryTypes({}))

  it('keeps one shared array and object, refilled in place', () => {
    const list = QUERY_TYPES
    const defs = QUERY_TYPE_DEFS
    registerQueryTypes({ zeta: { custom: true, label: 'Zeta' }, alfa: { custom: true, label: 'Alfa' }, free: { prompt: 'x' } })
    expect(QUERY_TYPES).toBe(list)
    expect(QUERY_TYPE_DEFS).toBe(defs)
    expect(QUERY_TYPES.map(q => q.key)).toEqual([...BUILTIN_QUERY_TYPES.map(q => q.key), 'alfa', 'zeta'])
    expect(Object.keys(QUERY_TYPE_DEFS)).toEqual(['zeta', 'alfa', 'free'])
    registerQueryTypes(null)
    expect(QUERY_TYPES).toHaveLength(BUILTIN_QUERY_TYPES.length)
    expect(QUERY_TYPE_DEFS).toEqual({})
  })

  it('reads the declared answer shape of structured types only', () => {
    registerQueryTypes({
      risk: { custom: true, structured: true, doc_fields: [{ key: 'a', label: 'A' }, { key: '', label: 'tom' }] },
      plain: { custom: true },
    })
    expect(specFor('risk')).toEqual({ docNotes: [], docFields: [{ key: 'a', label: 'A' }], itemFields: [], topFields: [], itemsLabel: 'funn' })
    expect(specFor('plain')).toBeNull()
    expect(specFor('unknown')).toBeNull()
  })

  it('narrows a bank to its saved list, never to nothing', () => {
    expect(queryTypesForIndex('a', null)).toEqual(QUERY_TYPES)
    expect(queryTypesForIndex('a', { a: ['personas'] }).map(q => q.key)).toEqual(['personas'])
    expect(queryTypesForIndex('a', { a: ['gone'] }).map(q => q.key)).toEqual(['free'])
    expect(queryTypesForIndex('a', { b: [] })).toHaveLength(QUERY_TYPES.length)
    expect(defaultQueryTypeKeys()).toEqual(BUILTIN_QUERY_TYPES.map(q => q.key))
  })

  it('maps output keys, with findings for anything else', () => {
    expect(outputKeyFor('strategisk_risiko')).toBe('risikoomrader')
    expect(outputKeyFor('custom_x')).toBe('findings')
  })

  it('names a log entry by question, then template', () => {
    expect(conversationTitle({ question: ' Hva? ' })).toBe('Hva?')
    expect(conversationTitle({ question: '', queryType: 'personas' })).toBe('Personas')
    expect(conversationTitle({ queryType: 'nope' })).toBe('Analyse')
  })
})

describe('example question registry', () => {
  afterEach(() => registerExampleQuestions({}))
  it('prefers stored questions, then the built-in set, then the default', () => {
    registerExampleQuestions({ bank: ['Lagret?'], tom: [] })
    expect(examplesFor('bank')).toEqual(['Lagret?'])
    expect(examplesFor('tom')).toBe(EXAMPLE_QUESTIONS._default)
    registerExampleQuestions(null)
    expect(examplesFor('bank')).toBe(EXAMPLE_QUESTIONS._default)
  })
})
