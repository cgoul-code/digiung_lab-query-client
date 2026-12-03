// Answers the app's API calls in the browser with the same fixtures the
// Vitest/MSW tests use (src/test/mocks/fixtures.js).
import * as fx from '../src/test/mocks/fixtures.js'

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

export async function mockApi(page, overrides = {}) {
  const calls = []
  await page.route('**/.auth/me', route => route.fulfill({ status: 404, body: '' }))
  await page.route(`${fx.API_BASE}/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    const method = req.method()
    const q = (k) => url.searchParams.get(k) || ''
    calls.push({ method, path, search: url.search, body: req.postDataJSON?.() ?? null })

    const key = `${method} ${path}`
    if (overrides[key]) return overrides[key](route, req)

    if (method === 'GET') {
      switch (path) {
        case '/health': return json(route, fx.healthReady)
        case '/indexes': return json(route, fx.indexes)
        case '/bank-labels': return json(route, fx.bankLabels)
        case '/query-types': return json(route, fx.queryTypes)
        case '/admin/index-query-types': return json(route, fx.indexQueryTypes)
        case '/admin/example-questions': return json(route, fx.exampleQuestions)
        case '/me': return json(route, fx.meAnonymous)
        case '/history': return json(route, fx.historyAnonymous)
        case '/skills': return json(route, fx.skillsByIndex[q('index_name')] || [])
        case '/document-store/filter-options': return json(route, fx.filterOptions[q('index_name')] || { _entries: [] })
        case '/admin/entries': return json(route, fx.adminEntries(q('index_name')))
        case '/admin/entries/stats': return json(route, fx.entryStats(q('index_name')))
        case '/admin/reindex/pending': return json(route, fx.reindexPending(q('index_name')))
        case '/admin/reports': return json(route, fx.adminReports)
        case '/admin/skills': return json(route, fx.adminSkills)
        case '/admin/query-types': return json(route, fx.adminQueryTypes)
      }
      if (path.startsWith('/aggregate/stream/')) {
        const last = Number(q('last'))
        const progress = fx.aggregateProgressEvents
        if (last < progress.length) return json(route, { status: 'running', events: progress.slice(last), total: progress.length })
        const started = calls.find(c => c.method === 'POST' && c.path === '/aggregate/stream')?.body || {}
        return json(route, { status: 'done', events: [fx.aggregateResultEvent({ question: started.question || '' })], total: progress.length + 1 })
      }
    }
    if (method === 'POST' && path === '/aggregate/stream') return json(route, { job_id: fx.aggregateJobId })
    if (method === 'POST' && path.startsWith('/aggregate/cancel/')) return json(route, { ok: true, status: 'cancelling' })
    if (method === 'POST' && path === '/skill/query') return json(route, fx.skillAnswer(req.postDataJSON()))
    if (method === 'PUT' && path === '/history') return json(route, { ok: false, user: null, stored: false })

    return json(route, { error: `No mock for ${key}` }, 501)
  })
  return calls
}
