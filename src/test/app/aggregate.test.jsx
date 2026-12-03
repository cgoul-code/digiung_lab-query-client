// Characterization tests: the aggregate analysis job (POST /aggregate/stream,
// then polling GET /aggregate/stream/<id>?last=N every 600 ms).
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'

const api = (p) => `${fx.API_BASE}${p}`
const POLL_WAIT = { timeout: 5000 }

function resultCard() {
  return screen.getByText('Aggregert analyse').parentElement.parentElement
}

describe('aggregate analysis', () => {
  it('starts a job, polls it to completion and renders the result card', async () => {
    let started = null
    const polls = []
    server.use(
      http.post(api('/aggregate/stream'), async ({ request }) => {
        started = await request.json()
        return HttpResponse.json({ job_id: fx.aggregateJobId })
      }),
      http.get(api('/aggregate/stream/:jobId'), ({ request, params }) => {
        const last = Number(new URL(request.url).searchParams.get('last'))
        polls.push([params.jobId, last])
        const progress = fx.aggregateProgressEvents
        if (last === 0) return HttpResponse.json({ status: 'running', events: progress, total: progress.length })
        return HttpResponse.json({
          status: 'done',
          events: [fx.aggregateResultEvent({ question: 'Hva med skjermtid?' })],
          total: progress.length + 1,
        })
      }),
    )
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Hva med skjermtid?')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))

    // Placeholder card while the job runs.
    expect(await screen.findByText('kjører…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Avbryt' })).toBeInTheDocument()

    await screen.findByText('Økt skjermtid', {}, POLL_WAIT)
    expect(started).toEqual({
      question: 'Hva med skjermtid?', query_type: 'free', chunks_per_doc: 8,
      index_name: 'ungdata', include_aggregate: true, language: 'no',
    })
    expect(polls).toEqual([[fx.aggregateJobId, 0], [fx.aggregateJobId, 3]])

    const card = resultCard()
    expect(within(card).queryByText('kjører…')).not.toBeInTheDocument()
    expect(within(card).getByText('dokumenter besøkt')).toBeInTheDocument()
    expect(within(card).getByText('Ensomhet')).toBeInTheDocument()
    expect(within(card).getByText('Analyse per funn (2)')).toBeInTheDocument()
    expect(screen.getByText('3 dokumenter · 2 med funn · 2 resultater')).toBeInTheDocument()

    // Report links point at the selected server.
    const docx = within(card).getByRole('link', { name: 'Last ned rapport (.docx)' })
    expect(docx).toHaveAttribute('href', `${fx.API_BASE}/aggregate/report/${fx.aggregateJobId}`)
    expect(within(card).getByRole('link', { name: 'Last ned PDF' }))
      .toHaveAttribute('href', `${fx.API_BASE}/aggregate/report/${fx.aggregateJobId}?format=pdf`)

    // Saved in the log.
    const stored = JSON.parse(window.localStorage.getItem('digiung_lab.history'))
    expect(stored[0]).toMatchObject({ mode: 'aggregate', queryType: 'free', index: 'ungdata', question: 'Hva med skjermtid?' })
    expect(screen.getByRole('button', { name: 'Analyser' })).toBeInTheDocument()
  })

  it('sends active filters joined with ";" and n_personas only for Personas', async () => {
    let started = null
    server.use(http.post(api('/aggregate/stream'), async ({ request }) => {
      started = await request.json()
      return HttpResponse.json({ job_id: fx.aggregateJobId })
    }))
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: /^Personas/ }))
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await waitFor(() => expect(started).not.toBeNull())
    expect(started).toMatchObject({ query_type: 'personas', n_personas: 3, question: '' })
    expect(started.filters).toBeUndefined()
    await screen.findByText(/dokumenter · 2 med funn/, {}, POLL_WAIT)
  })

  it('shows the cancellation when the user presses "Avbryt"', async () => {
    let cancelled = false
    let cancelUrl = null
    server.use(
      http.get(api('/aggregate/stream/:jobId'), ({ request }) => {
        const last = Number(new URL(request.url).searchParams.get('last'))
        if (!cancelled) return HttpResponse.json({ status: 'running', events: [], total: last })
        return HttpResponse.json({ status: 'cancelled', events: [{ event: 'cancelled', message: 'Avbrutt av bruker' }], total: last + 1 })
      }),
      http.post(api('/aggregate/cancel/:jobId'), ({ request }) => {
        cancelled = true
        cancelUrl = new URL(request.url).pathname
        return HttpResponse.json({ ok: true, status: 'cancelling' })
      }),
    )
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    // Wait until the job id is known, i.e. the first poll has happened.
    await new Promise(r => setTimeout(r, 700))
    await user.click(screen.getByRole('button', { name: 'Avbryt' }))
    expect(await screen.findByText('Avbrutt: Avbrutt av bruker', {}, POLL_WAIT)).toBeInTheDocument()
    expect(cancelUrl).toBe(`/aggregate/cancel/${fx.aggregateJobId}`)
    expect(screen.queryByText('kjører…')).not.toBeInTheDocument()
    expect(window.localStorage.getItem('digiung_lab.history')).toBeNull()
  })

  it('reports an "error" event from the job', async () => {
    server.use(http.get(api('/aggregate/stream/:jobId'), () => HttpResponse.json({
      status: 'error', events: [{ event: 'error', message: 'LLM utilgjengelig' }], total: 1,
    })))
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    expect(await screen.findByText('Feil: LLM utilgjengelig', {}, POLL_WAIT)).toBeInTheDocument()
    expect(screen.queryByText('kjører…')).not.toBeInTheDocument()
  })

  it('a 503 on start shows the server\'s own Norwegian message (M1)', async () => {
    server.use(http.post(api('/aggregate/stream'), () => HttpResponse.json({
      error: 'server_not_ready', ready: false, status: 'loading', message: 'Laster dokumentbanker…',
    }, { status: 503 })))
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    expect(await screen.findAllByText('Laster dokumentbanker…')).not.toHaveLength(0)
    expect(screen.queryByText(/server_not_ready/)).not.toBeInTheDocument()
  })

  it('a 429 too_many_jobs on start shows the server message and no stuck card', async () => {
    server.use(http.post(api('/aggregate/stream'), () => HttpResponse.json({
      error: 'For mange analyser kjører akkurat nå. Prøv igjen om litt.', code: 'too_many_jobs',
    }, { status: 429 })))
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    expect(await screen.findAllByText('For mange analyser kjører akkurat nå. Prøv igjen om litt.')).not.toHaveLength(0)
    expect(screen.queryByText('kjører…')).not.toBeInTheDocument()
    expect(within(resultCard()).getByRole('button', { name: 'Fjern resultatet fra visningen' })).toBeInTheDocument()
  })

  it('an HTML 502 from the front end shows a readable message, not a JSON parse error (M1)', async () => {
    server.use(http.post(api('/aggregate/stream'), () => new HttpResponse('<html><body>502 Bad Gateway</body></html>', {
      status: 502, headers: { 'Content-Type': 'text/html' },
    })))
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    expect(await screen.findAllByText(/Serveren svarer ikke akkurat nå \(feil 502\)/)).not.toHaveLength(0)
    expect(screen.queryByText(/Unexpected token|JSON/)).not.toBeInTheDocument()
  })

  it('a network error while polling is retried, then ends the run with an error on the card (H2)', async () => {
    let polls = 0
    server.use(http.get(api('/aggregate/stream/:jobId'), () => { polls++; return HttpResponse.error() }))
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    expect(await screen.findAllByText(/^Nettverksfeil: /, {}, { timeout: 10000 })).not.toHaveLength(0)
    expect(polls).toBe(4)   // the first try plus three retries
    expect(within(resultCard()).queryByText('kjører…')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Analyser' })).toBeInTheDocument()
  })

  it('a transient 502 while polling is retried and the run completes (H2)', async () => {
    let failed = false
    server.use(http.get(api('/aggregate/stream/:jobId'), ({ request }) => {
      if (!failed) { failed = true; return new HttpResponse('<html>Bad Gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } }) }
      const last = Number(new URL(request.url).searchParams.get('last'))
      return HttpResponse.json({ status: 'done', events: [fx.aggregateResultEvent({ question: '' })].slice(last), total: 1 })
    }))
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    expect(await screen.findByText('Økt skjermtid', {}, POLL_WAIT)).toBeInTheDocument()
  })

  // Audit H2: a non-OK poll (job gone after a restart) used to break the loop
  // but leave the placeholder card loading forever, with no way to dismiss it.
  it('a 404 while polling ends the run with an error that can be dismissed (H2)', async () => {
    server.use(http.get(api('/aggregate/stream/:jobId'), () => HttpResponse.json({ error: 'Job not found' }, { status: 404 })))
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await screen.findByRole('button', { name: 'Analyser' }, POLL_WAIT)
    const card = resultCard()
    expect(within(card).queryByText('kjører…')).not.toBeInTheDocument()
    expect(within(card).getByText(/Analysejobben finnes ikke lenger på serveren/)).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Fjern resultatet fra visningen' }))
    expect(screen.queryByText('Aggregert analyse')).not.toBeInTheDocument()
  })

  // Audit H4: cards were keyed by array index, so a new result (prepended)
  // inherited the open/closed state of the card that used to be first.
  it('a new result does not inherit the UI state of an older card (H4)', async () => {
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await user.click(await screen.findByText('Analyse per funn (2)', {}, POLL_WAIT))
    const isOpen = (card) => !!within(card).getByText(/^Analyse per funn/).previousSibling.style.transform.includes('rotate')
    expect(isOpen(resultCard())).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await waitFor(() => expect(screen.getAllByText('Analyse per funn (2)')).toHaveLength(2), POLL_WAIT)
    const [newer, older] = screen.getAllByText('Aggregert analyse').map(el => el.parentElement.parentElement)
    expect(isOpen(newer)).toBe(false)
    expect(isOpen(older)).toBe(true)
  })

  it('dismissing a finished result removes the card but keeps the log entry', async () => {
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await screen.findByText('Økt skjermtid', {}, POLL_WAIT)
    await user.click(within(resultCard()).getByRole('button', { name: 'Fjern resultatet fra visningen' }))
    expect(screen.queryByText('Aggregert analyse')).not.toBeInTheDocument()
    expect(screen.getByText('Klar til å analysere på tvers av dokumentene')).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem('digiung_lab.history'))).toHaveLength(1)
  })
})

// Audit H6: the report links used the build-time API base and opened a raw
// JSON error once the job had expired on the server.
describe('report downloads (H6)', () => {
  const storeHistoryWithJob = () => {
    const entry = fx.historyEntry({ id: 'cj', question: 'Med rapport' })
    entry.result._job_id = 'old-job'
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([entry]))
  }
  const sidebar = () => screen.getByText('Samtalelogg').closest('aside')

  it('builds the links from the server chosen in Settings', async () => {
    const other = 'http://other.test'
    server.use(
      http.get(`${other}/health`, () => HttpResponse.json(fx.healthReady)),
      http.get(`${other}/indexes`, () => HttpResponse.json(fx.indexes)),
      http.get(`${other}/bank-labels`, () => HttpResponse.json(fx.bankLabels)),
      http.get(`${other}/query-types`, () => HttpResponse.json(fx.queryTypes)),
      http.get(`${other}/admin/index-query-types`, () => HttpResponse.json(fx.indexQueryTypes)),
      http.get(`${other}/admin/example-questions`, () => HttpResponse.json({})),
      http.get(`${other}/me`, () => HttpResponse.json(fx.meAnonymous)),
      http.get(`${other}/skills`, () => HttpResponse.json([])),
      http.get(`${other}/document-store/filter-options`, () => HttpResponse.json({ _entries: [] })),
    )
    storeHistoryWithJob()
    const { user } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    fireEvent.change(screen.getByDisplayValue(fx.API_BASE), { target: { value: other } })
    await user.click(screen.getByRole('button', { name: 'Lukk' }))
    await user.click(within(sidebar()).getByText('Med rapport'))
    await waitFor(() => expect(screen.getByRole('link', { name: 'Last ned PDF' }))
      .toHaveAttribute('href', `${other}/aggregate/report/old-job?format=pdf`))
  })

  it('explains an expired job instead of opening the raw error', async () => {
    server.use(http.get(api('/aggregate/report/:jobId'), () => HttpResponse.json({ error: 'Job not found — may have expired' }, { status: 404 })))
    storeHistoryWithJob()
    const { user } = await renderApp()
    await user.click(within(sidebar()).getByText('Med rapport'))
    const link = await screen.findByRole('link', { name: 'Last ned rapport (.docx)' })
    await user.click(link)
    expect(await screen.findByText(/Rapporten er ikke lenger tilgjengelig/)).toBeInTheDocument()
  })
})

// Audit H8/H9: controls that must not change during a run were only
// mouse-blocked (pointer-events), and the samtalelogg stayed usable.
describe('locked controls during a run (H8)', () => {
  const runForever = () => server.use(http.get(api('/aggregate/stream/:jobId'),
    () => HttpResponse.json({ status: 'running', events: [], total: 0 })))

  it('disables the bank selector and template tiles, not just for the mouse', async () => {
    runForever()
    const { user, bankSelect } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await screen.findByText('kjører…')
    expect(bankSelect).toBeDisabled()
    expect(bankSelect.closest('[inert]')).not.toBeNull()
    expect(screen.getByRole('button', { name: /^Personas/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Rediger analysemalen Temaanalyse' })).toBeDisabled()
    // Keyboard: a disabled select ignores the change.
    bankSelect.focus()
    await user.keyboard('{ArrowDown}')
    expect(bankSelect).toHaveValue('ungdata')
  })

  // Review B #7: the status line sat inside the inert row (hidden from screen
  // readers), focus fell to the page, and the filter drawer stayed usable.
  it('keeps the status readable, moves focus to it, and locks the drawers', async () => {
    runForever()
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.click(screen.getByText('Analysedybde'))
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Skjermtid{Enter}')
    await screen.findByText('kjører…')
    const status = screen.getByRole('status')
    expect(status.closest('[inert]')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(status))
    expect(screen.getByText('Chunks per doc').closest('[inert]')).not.toBeNull()
    // The run was not cancelled by the Enter that started it.
    expect(screen.getByRole('button', { name: 'Avbryt' })).toBeInTheDocument()
  })

  it('locks the samtalelogg so opening an entry cannot orphan the run', async () => {
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([fx.historyEntry({ id: 'old', question: 'Gammel analyse' })]))
    runForever()
    const { user } = await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    await user.type(screen.getByLabelText('Spørsmål til dokumentene'), 'Ny analyse')
    await user.click(screen.getByRole('button', { name: 'Analyser' }))
    await screen.findByText('kjører…')
    const aside = screen.getByText('Samtalelogg').closest('aside')
    expect(within(aside).getByText('Loggen er låst mens analysen kjører.')).toBeInTheDocument()
    expect(within(aside).getByTitle('Slett samtale')).toBeDisabled()
    expect(within(aside).getByRole('button', { name: 'Tøm hele loggen' })).toBeDisabled()
    // Even a click that gets through does nothing.
    within(aside).getByText('Gammel analyse').click()
    await new Promise(r => setTimeout(r, 50))
    expect(screen.getByText('kjører…')).toBeInTheDocument()
    expect(screen.getByLabelText('Spørsmål til dokumentene')).toHaveValue('Ny analyse')
  })
})

// Review B #2: the filename comes from Content-Disposition, which a
// cross-origin fetch can read only when the server exposes it.
describe('report download filename', () => {
  const sidebar = () => screen.getByText('Samtalelogg').closest('aside')
  async function downloadPdf(headers) {
    server.use(http.get(api('/aggregate/report/:jobId'), () => new HttpResponse('%PDF-1.4', { status: 200, headers: { 'Content-Type': 'application/pdf', ...headers } })))
    const entry = fx.historyEntry({ id: 'cj', question: 'Hva med skjermtid?' })
    entry.result._job_id = 'job-1'
    window.localStorage.setItem('digiung_lab.history', JSON.stringify([entry]))
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const names = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { names.push(this.download) })
    const { user } = await renderApp()
    await user.click(within(sidebar()).getByText('Hva med skjermtid?'))
    await user.click(await screen.findByRole('link', { name: 'Last ned PDF' }))
    await waitFor(() => expect(names).toHaveLength(1))
    return names[0]
  }

  it('uses the name in an exposed Content-Disposition header', async () => {
    const name = await downloadPdf({
      'Content-Disposition': "attachment; filename*=UTF-8''Hva_med_skjermtid_.pdf",
      'Access-Control-Expose-Headers': 'Content-Disposition',
    })
    expect(name).toBe('Hva_med_skjermtid_.pdf')
  })

  it('falls back to a name from the question when the header is not readable', async () => {
    expect(await downloadPdf({})).toBe('Hva_med_skjermtid_.pdf')
  })
})
