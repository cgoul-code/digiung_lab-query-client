import { http, HttpResponse } from 'msw'
import * as fx from './fixtures.js'

const api = (path) => `${fx.API_BASE}${path}`

// Every request the app makes at startup and in the main flows. Tests swap
// individual routes with server.use(...) for error and edge cases.
export const handlers = [
  // Bootstrap
  http.get(api('/health'), () => HttpResponse.json(fx.healthReady)),
  http.get(api('/indexes'), () => HttpResponse.json(fx.indexes)),
  http.get(api('/bank-labels'), () => HttpResponse.json(fx.bankLabels)),
  http.get(api('/query-types'), () => HttpResponse.json(fx.queryTypes)),
  http.get(api('/admin/index-query-types'), () => HttpResponse.json(fx.indexQueryTypes)),
  http.get(api('/admin/example-questions'), () => HttpResponse.json(fx.exampleQuestions)),
  http.get(api('/me'), () => HttpResponse.json(fx.meAnonymous)),
  http.get(api('/history'), () => HttpResponse.json(fx.historyAnonymous)),
  http.put(api('/history'), () => HttpResponse.json({ ok: false, user: null, stored: false })),
  // Static Web Apps auth probe (same origin as the SPA; absent locally).
  http.get('*/.auth/me', () => new HttpResponse(null, { status: 404 })),

  // Per bank
  http.get(api('/skills'), ({ request }) => {
    const name = new URL(request.url).searchParams.get('index_name') || ''
    return HttpResponse.json(fx.skillsByIndex[name] || [])
  }),
  http.get(api('/document-store/filter-options'), ({ request }) => {
    const name = new URL(request.url).searchParams.get('index_name') || ''
    const opts = fx.filterOptions[name]
    return opts ? HttpResponse.json(opts) : HttpResponse.json({ _entries: [] })
  }),

  // Skill query
  http.post(api('/skill/query'), async ({ request }) => {
    const body = await request.json()
    return HttpResponse.json(fx.skillAnswer(body))
  }),

  // Aggregate job: start, poll (stateless by ?last=), cancel
  http.post(api('/aggregate/stream'), () => HttpResponse.json({ job_id: fx.aggregateJobId })),
  http.get(api('/aggregate/stream/:jobId'), ({ request }) => {
    const last = Number(new URL(request.url).searchParams.get('last') || 0)
    const progress = fx.aggregateProgressEvents
    if (last < progress.length) {
      return HttpResponse.json({ status: 'running', events: progress.slice(last), total: progress.length })
    }
    return HttpResponse.json({
      status: 'done',
      events: [fx.aggregateResultEvent({ question: '' })].slice(last - progress.length),
      total: progress.length + 1,
    })
  }),
  http.post(api('/aggregate/cancel/:jobId'), () => HttpResponse.json({ ok: true, status: 'cancelling' })),

  // Admin: document bank panel
  http.get(api('/admin/entries'), ({ request }) => {
    const name = new URL(request.url).searchParams.get('index_name') || ''
    return HttpResponse.json(fx.adminEntries(name))
  }),
  http.get(api('/admin/entries/stats'), ({ request }) => {
    const name = new URL(request.url).searchParams.get('index_name') || ''
    return HttpResponse.json(fx.entryStats(name))
  }),
  http.get(api('/admin/reindex/pending'), ({ request }) => {
    const name = new URL(request.url).searchParams.get('index_name') || ''
    return HttpResponse.json(fx.reindexPending(name))
  }),
  http.get(api('/admin/reports'), () => HttpResponse.json(fx.adminReports)),
  // Build: start, then poll. The server turns status 'done' only after the
  // 'reload' event, which follows ingest's own 'done' event.
  http.post(api('/admin/reindex'), ({ request }) => {
    const mode = new URL(request.url).searchParams.get('mode') || 'incremental'
    return HttpResponse.json({ job_id: fx.reindexJobId, mode })
  }),
  http.get(api('/admin/reindex/:jobId'), ({ request }) => {
    const last = Number(new URL(request.url).searchParams.get('last') || 0)
    const events = fx.reindexEvents
    return HttpResponse.json({ status: 'done', events: events.slice(last), total: events.length })
  }),
  http.delete(api('/admin/indexes'), ({ request }) => {
    const name = new URL(request.url).searchParams.get('index_name') || ''
    return HttpResponse.json({ ok: true, name, removed: fx.removedBank(name) })
  }),

  // Admin: skills and templates panels
  http.get(api('/admin/skills'), () => HttpResponse.json(fx.adminSkills)),
  http.get(api('/admin/query-types'), () => HttpResponse.json(fx.adminQueryTypes)),
]
