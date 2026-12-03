// Every endpoint wrapper: the URL and options it hands to fetch.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as catalog from '../../api/catalog.js'
import * as history from '../../api/history.js'
import * as aggregate from '../../api/aggregate.js'
import * as docs from '../../api/adminDocs.js'
import * as templates from '../../api/adminTemplates.js'
import * as skills from '../../api/adminSkills.js'

const B = 'http://api.test'
const JSON_HEADERS = { 'Content-Type': 'application/json' }
const sent = (method, body) => ({ method, headers: JSON_HEADERS, body: JSON.stringify(body) })
let fetch
beforeEach(() => { fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}')) })
const call = async (p) => { await p; return fetch.mock.calls[0] }

describe('endpoint wrappers', () => {
  const signal = new AbortController().signal
  const fd = new FormData()
  const cases = [
    [() => catalog.fetchHealth(B), `${B}/health`, { cache: 'no-store' }],
    [() => catalog.fetchIndexes(B), `${B}/indexes`, undefined],
    [() => catalog.fetchBankLabels(B), `${B}/bank-labels`, undefined],
    [() => catalog.fetchQueryTypes(B), `${B}/query-types`, undefined],
    [() => catalog.fetchIndexQueryTypes(B), `${B}/admin/index-query-types`, undefined],
    [() => catalog.fetchExampleQuestions(B), `${B}/admin/example-questions`, undefined],
    [() => catalog.fetchFilterOptions(B, 'ung data', signal), `${B}/document-store/filter-options?index_name=ung%20data`, { signal }],
    [() => catalog.fetchFilterOptions(B, '', null), `${B}/document-store/filter-options`, undefined],
    [() => catalog.fetchBankSkills(B, 'a/b'), `${B}/skills?index_name=a%2Fb`, undefined],
    [() => history.fetchMe(B), `${B}/me`, { cache: 'no-store' }],
    [() => history.fetchAuthMe(), '/.auth/me', { cache: 'no-store' }],
    [() => history.fetchHistory(B), `${B}/history`, { cache: 'no-store' }],
    [() => history.saveHistory(B, [1]), `${B}/history`, sent('PUT', { history: [1] })],
    [() => aggregate.startAggregate(B, { q: 1 }, signal), `${B}/aggregate/stream`, { ...sent('POST', { q: 1 }), signal }],
    [() => aggregate.pollAggregate(B, 'j1', 4), `${B}/aggregate/stream/j1?last=4`, undefined],
    [() => aggregate.cancelAggregate(B, 'j1'), `${B}/aggregate/cancel/j1`, { method: 'POST' }],
    [() => aggregate.querySkill(B, { q: 1 }, signal), `${B}/skill/query`, { ...sent('POST', { q: 1 }), signal }],
    [() => docs.fetchEntries(B, 'b'), `${B}/admin/entries?index_name=b`, undefined],
    [() => docs.addEntry(B, 'b', { t: 1 }), `${B}/admin/entries?index_name=b`, sent('POST', { t: 1 })],
    [() => docs.uploadEntry(B, 'b', fd), `${B}/admin/entries?index_name=b`, { method: 'POST', body: fd }],
    [() => docs.updateEntry(B, 'b', 'k&1', { t: 1 }), `${B}/admin/entries?index_name=b&key=k%261`, sent('PUT', { t: 1 })],
    [() => docs.deleteEntry(B, 'b', 'k'), `${B}/admin/entries?index_name=b&key=k`, { method: 'DELETE' }],
    [() => docs.fetchEntryStats(B, 'b'), `${B}/admin/entries/stats?index_name=b`, undefined],
    [() => docs.deriveEntryMetadata(B, 'b', 'k'), `${B}/admin/derive-metadata`, sent('POST', { index_name: 'b', key: 'k' })],
    [() => docs.deriveFileMetadata(B, fd), `${B}/admin/derive-metadata`, { method: 'POST', body: fd }],
    [() => docs.startReindex(B, 'b', 'full'), `${B}/admin/reindex?index_name=b&mode=full`, { method: 'POST' }],
    [() => docs.pollReindex(B, 'j', 0), `${B}/admin/reindex/j?last=0`, undefined],
    [() => docs.backfillManifest(B, 'b'), `${B}/admin/reindex/backfill-manifest?index_name=b`, { method: 'POST' }],
    [() => docs.fetchReports(B), `${B}/admin/reports`, undefined],
    [() => docs.saveExampleQuestions(B, 'b', ['q']), `${B}/admin/example-questions/b`, sent('PUT', { questions: ['q'] })],
    [() => docs.createIndex(B, { name: 'b' }), `${B}/admin/indexes`, sent('POST', { name: 'b' })],
    [() => docs.deleteIndex(B, 'a b'), `${B}/admin/indexes?index_name=a%20b&confirm=a%20b`, { method: 'DELETE' }],
    [() => docs.saveBankLabel(B, 'b', 'Bank'), `${B}/admin/bank-labels/b`, sent('PUT', { label: 'Bank' })],
    [() => templates.fetchAdminQueryTypes(B), `${B}/admin/query-types`, undefined],
    [() => templates.composeTemplate(B, { w: 1 }), `${B}/admin/query-types/compose`, sent('POST', { wizard: { w: 1 } })],
    [() => templates.saveQueryType(B, null, { a: 1 }), `${B}/admin/query-types`, sent('POST', { a: 1 })],
    [() => templates.saveQueryType(B, 'k', { a: 1 }), `${B}/admin/query-types/k`, sent('PUT', { a: 1 })],
    [() => templates.suggestQueryType(B, 'L', 'D'), `${B}/admin/query-types/suggest`, sent('POST', { label: 'L', description: 'D' })],
    [() => templates.setQueryTypeBuiltin(B, 'k', true), `${B}/admin/query-types/k/builtin`, sent('POST', { builtin: true })],
    [() => templates.deleteQueryType(B, 'k'), `${B}/admin/query-types/k`, { method: 'DELETE' }],
    [() => templates.saveBankQueryTypes(B, 'b', ['x']), `${B}/admin/index-query-types/b`, sent('PUT', { query_types: ['x'] })],
    [() => skills.fetchAdminSkills(B), `${B}/admin/skills`, undefined],
    [() => skills.createSkill(B, { a: 1 }), `${B}/admin/skills`, sent('POST', { a: 1 })],
    [() => skills.updateSkill(B, 'k', { a: 1 }), `${B}/admin/skills/k`, sent('PUT', { a: 1 })],
    [() => skills.deleteSkill(B, 'k'), `${B}/admin/skills/k`, { method: 'DELETE', headers: JSON_HEADERS, body: undefined }],
    [() => skills.saveBankSkills(B, 'b', ['s']), `${B}/admin/index-skills/b`, sent('PUT', { skills: ['s'] })],
  ]
  it.each(cases.map(([fn, url, opts]) => [url, fn, opts]))('%s', async (url, fn, opts) => {
    const [gotUrl, gotOpts] = await call(fn())
    expect(gotUrl).toBe(url)
    expect(gotOpts).toEqual(opts)
  })

  it('retries the document list and the pending list', async () => {
    fetch.mockResolvedValue(new Response('{}'))
    await docs.fetchEntriesWithRetry(B, 'b', { onWait: () => {} })
    await docs.fetchPendingWithRetry(B, 'b')
    expect(fetch.mock.calls.map(c => c[0])).toEqual([`${B}/admin/entries?index_name=b`, `${B}/admin/reindex/pending?index_name=b`])
  })
})
