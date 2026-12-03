// Characterization tests: app bootstrap. They pin down what App.jsx does
// today so the planned split into components can be checked against it.
import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../mocks/server.js'
import * as fx from '../mocks/fixtures.js'
import { renderApp } from '../renderApp.jsx'
import { App } from '../../app/App.jsx'
import userEvent from '@testing-library/user-event'

const api = (p) => `${fx.API_BASE}${p}`

describe('boot', () => {
  it('renders the bank list from /indexes with labels from /bank-labels', async () => {
    const { bankSelect } = await renderApp()
    const options = [...bankSelect.querySelectorAll('option')].map(o => [o.value, o.textContent])
    expect(options).toEqual([['ungdata', 'Ungdata-rapporter'], ['velferd', 'Velferd og NAV']])
    expect(bankSelect).toHaveValue('ungdata')
  })

  it('restores the last-used bank from localStorage', async () => {
    window.localStorage.setItem('digiung_lab.index', 'velferd')
    render(<App />)
    expect(await screen.findByDisplayValue('Velferd og NAV')).toBeInTheDocument()
  })

  it('offers every template on a bank without pins, only the pinned ones otherwise', async () => {
    const { user, bankSelect } = await renderApp()
    for (const label of ['Problemer', 'Kritiske øyeblikk', 'Personas', 'Fri dybdeanalyse', 'Strategisk risiko', 'WHO-kode compliance', 'Temaanalyse']) {
      expect(screen.getByRole('button', { name: new RegExp(`^${label}`) })).toBeInTheDocument()
    }
    // The custom template gets an edit pencil; built-ins do not.
    expect(screen.getByRole('button', { name: 'Rediger analysemalen Temaanalyse' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rediger analysemalen Problemer' })).not.toBeInTheDocument()

    await user.selectOptions(bankSelect, 'velferd')
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Personas/ })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /^Problemer/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Fri dybdeanalyse/ })).toBeInTheDocument()
    expect(window.localStorage.getItem('digiung_lab.index')).toBe('velferd')
  })

  it('restores the saved template only once the catalogue is known', async () => {
    window.localStorage.setItem('digiung_lab.queryType', 'tema_analyse')
    await renderApp()
    // The saved custom template is not overwritten with 'free' while loading.
    await waitFor(() => expect(window.localStorage.getItem('digiung_lab.queryType')).toBe('tema_analyse'))
    expect(screen.getByPlaceholderText('Finn gjennomgående temaer')).toBeInTheDocument()
  })

  it('points to «Eksempler» from the empty state, which offers the stored questions', async () => {
    const { user } = await renderApp()
    expect(screen.getByText('Klar til å analysere på tvers av dokumentene')).toBeInTheDocument()
    expect(screen.getByText('Skriv et spørsmål over, eller velg et under «Eksempler».')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hva sier rapportene om skjermtid?' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Eksempler' }))
    const dialog = screen.getByRole('dialog', { name: 'Eksempler på spørsmål' })
    expect(within(dialog).getByRole('button', { name: 'Hva sier rapportene om skjermtid?' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Hvordan har ensomhet utviklet seg?' })).toBeInTheDocument()
  })

  it('blocks analysis with a banner while /health is not ready', async () => {
    server.use(http.get(api('/health'), () => HttpResponse.json(fx.healthLoading)))
    render(<App />)
    expect(await screen.findByText('Laster dokumentbanker: 1 av 2')).toBeInTheDocument()
    const bar = screen.getByRole('progressbar', { name: 'Laster dokumentbanker' })
    expect(bar).toHaveAttribute('aria-valuenow', '1')
    expect(bar).toHaveAttribute('aria-valuemax', '2')
    expect(screen.getByRole('button', { name: 'Analyser' })).toBeDisabled()
  })

  it('shows a progress bar that moves as /health reports more banks loaded', async () => {
    // The server loads its banks one at a time; each poll knows one more.
    const sequence = [
      { status: 'loading', ready: false, message: '', expected: [], loaded: [], failed: {} },
      { ...fx.healthLoading, expected: ['ungdata', 'velferd', 'barnevern'], loaded: [] },
      { ...fx.healthLoading, expected: ['ungdata', 'velferd', 'barnevern'], loaded: ['ungdata'] },
      { status: 'error', ready: false, message: 'Klarte ikke å laste indeks(er): velferd',
        expected: ['ungdata', 'velferd', 'barnevern'], loaded: ['ungdata'], failed: { velferd: 'Kunne ikke laste indeksen.' } },
      { ...fx.healthReady, expected: ['ungdata', 'velferd', 'barnevern'], loaded: ['ungdata', 'velferd', 'barnevern'] },
    ]
    let calls = 0
    server.use(http.get(api('/health'), () =>
      HttpResponse.json(sequence[Math.min(calls++, sequence.length - 1)], { status: calls < sequence.length ? 503 : 200 })))
    render(<App />)

    // Nothing known yet: an indeterminate bar, no values.
    const first = await screen.findByRole('progressbar', { name: 'Laster dokumentbanker' })
    expect(first).not.toHaveAttribute('aria-valuenow')
    expect(first).toHaveAttribute('aria-valuetext', 'Starter opp')

    expect(await screen.findByText('Laster dokumentbanker: 0 av 3', {}, { timeout: 4000 })).toBeInTheDocument()
    let bar = screen.getByRole('progressbar', { name: 'Laster dokumentbanker' })
    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '3')
    expect(bar).toHaveAttribute('aria-valuenow', '0')
    // Labels from /bank-labels where the bank has one, the key otherwise.
    expect(screen.getByText('Laster nå:').textContent).toBe('Laster nå: Ungdata-rapporter')

    expect(await screen.findByText('Laster dokumentbanker: 1 av 3', {}, { timeout: 4000 })).toBeInTheDocument()
    bar = screen.getByRole('progressbar', { name: 'Laster dokumentbanker' })
    expect(bar).toHaveAttribute('aria-valuenow', '1')
    expect(bar).toHaveAttribute('aria-valuetext', '1 av 3 dokumentbanker lastet')
    const chips = within(screen.getByRole('list', { name: 'Dokumentbanker' })).getAllByRole('listitem')
    expect(chips.map(c => [c.textContent, c.dataset.status])).toEqual([
      ['Ungdata-rapporter (lastet)', 'loaded'],
      ['Velferd og NAV (laster)', 'loading'],
      ['barnevern (venter)', 'pending'],
    ])

    // A failed bank shows as such while the rest go on loading.
    expect(await screen.findByText('Serveren er ikke klar', {}, { timeout: 4000 })).toBeInTheDocument()
    bar = screen.getByRole('progressbar', { name: 'Laster dokumentbanker' })
    expect(bar).toHaveAttribute('aria-valuetext', '1 av 3 dokumentbanker lastet, 1 feilet')
    const failed = within(screen.getByRole('list', { name: 'Dokumentbanker' })).getByText('Velferd og NAV').closest('li')
    expect(failed).toHaveAttribute('data-status', 'failed')
    expect(failed).toHaveAttribute('title', 'Feilet: Kunne ikke laste indeksen.')

    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument(), { timeout: 4000 })
    expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled()
  }, 15000)

  it('hides the health banner and enables "Analyser" once ready', async () => {
    await renderApp()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyser' })).toBeEnabled())
    expect(screen.queryByText('Laster inn dokumentbanker…')).not.toBeInTheDocument()
  })

  it('reports a failing /query-types (answering last) instead of offering a half catalogue', async () => {
    server.use(http.get(api('/query-types'), async () => {
      await delay(80)
      return HttpResponse.json({ error: 'boom' }, { status: 500 })
    }))
    render(<App />)
    expect(await screen.findByText(/Kunne ikke laste analysemalene fra serveren\. Last siden på nytt/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Fri dybdeanalyse/ })).not.toBeInTheDocument()
  })

  // Found in phase A: refreshIndexQueryTypes() cleared the shared error on
  // success, so a failed /query-types was wiped when the pins answered later.
  it('the /query-types error survives a later /admin/index-query-types answer', async () => {
    server.use(
      http.get(api('/query-types'), () => HttpResponse.json({ error: 'boom' }, { status: 500 })),
      http.get(api('/admin/index-query-types'), async () => { await delay(80); return HttpResponse.json(fx.indexQueryTypes) }),
    )
    render(<App />)
    await screen.findByDisplayValue('Ungdata-rapporter')
    await new Promise(r => setTimeout(r, 200))
    expect(screen.getByText(/Kunne ikke laste analysemalene/)).toBeInTheDocument()
  })

  // Audit M14: the user got no explanation when the bank list failed to load.
  it('a failing /indexes shows an error message (M14)', async () => {
    server.use(http.get(api('/indexes'), () => HttpResponse.json({ error: 'boom' }, { status: 500 })))
    render(<App />)
    expect(await screen.findByText(/Kunne ikke laste dokumentbank/i, {}, { timeout: 1500 })).toBeInTheDocument()
  })

  it('loads filter options for the selected bank into the filter panel', async () => {
    const { user } = await renderApp()
    await user.click(screen.getByText('Filtre'))
    expect(await screen.findByText('Publisert av')).toBeInTheDocument()
    expect(screen.queryByText('Kunne ikke laste filtervalg fra serveren')).not.toBeInTheDocument()
  })

  it('re-bootstraps against a new host when the Settings server URL changes', async () => {
    const other = 'http://other.test'
    server.use(
      http.get(`${other}/health`, () => HttpResponse.json(fx.healthReady)),
      http.get(`${other}/indexes`, () => HttpResponse.json(['annen_bank'])),
      http.get(`${other}/bank-labels`, () => HttpResponse.json({})),
      http.get(`${other}/query-types`, () => HttpResponse.json(fx.queryTypes)),
      http.get(`${other}/admin/index-query-types`, () => HttpResponse.json({})),
      http.get(`${other}/admin/example-questions`, () => HttpResponse.json({})),
      http.get(`${other}/me`, () => HttpResponse.json(fx.meAnonymous)),
      http.get(`${other}/skills`, () => HttpResponse.json([])),
      http.get(`${other}/document-store/filter-options`, () => HttpResponse.json({ _entries: [] })),
    )
    const { user, bankSelect } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    const input = screen.getByDisplayValue(fx.API_BASE)
    // One change event, as a paste would.
    fireEvent.change(input, { target: { value: other } })
    // The old server's banks are cleared first, so the selector is a new one.
    const newSelect = await screen.findByDisplayValue('annen_bank')
    expect(newSelect).not.toBe(bankSelect)
    expect(within(newSelect).queryByRole('option', { name: 'Velferd og NAV' })).not.toBeInTheDocument()
  })

  // Audit M4: every keystroke re-ran the bootstrap against partial hosts
  // (http://o, http://ot, ...), and the choice was lost on reload.
  it('typing a Server-URL bootstraps only the finished host, and remembers it (M4)', async () => {
    const other = 'http://other.test'
    const hosts = new Set()
    const onStart = ({ request }) => hosts.add(new URL(request.url).host)
    server.events.on('request:start', onStart)
    server.use(
      http.get(`${other}/health`, () => HttpResponse.json(fx.healthReady)),
      http.get(`${other}/indexes`, () => HttpResponse.json(['annen_bank'])),
      http.get(`${other}/bank-labels`, () => HttpResponse.json({})),
      http.get(`${other}/query-types`, () => HttpResponse.json(fx.queryTypes)),
      http.get(`${other}/admin/index-query-types`, () => HttpResponse.json({})),
      http.get(`${other}/admin/example-questions`, () => HttpResponse.json({})),
      http.get(`${other}/me`, () => HttpResponse.json(fx.meAnonymous)),
      http.get(`${other}/skills`, () => HttpResponse.json([])),
      http.get(`${other}/document-store/filter-options`, () => HttpResponse.json({ _entries: [] })),
    )
    try {
      const { user, unmount } = await renderApp()
      await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
      await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
      const input = screen.getByRole('textbox', { name: 'Server-URL' })
      await user.clear(input)
      await user.type(input, other)
      await screen.findByDisplayValue('annen_bank')
      // (the SPA's own origin is asked for /.auth/me)
      expect([...hosts].filter(h => h !== window.location.host).sort()).toEqual(['api.test', 'other.test'])
      expect(window.localStorage.getItem('digiung_lab.server')).toBe(other)

      unmount()
      render(<App />)
      expect(await screen.findByDisplayValue('annen_bank')).toBeInTheDocument()
    } finally {
      server.events.removeListener('request:start', onStart)
    }
  })

  it('an incomplete Server-URL is not used', async () => {
    const { user } = await renderApp()
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    const input = screen.getByRole('textbox', { name: 'Server-URL' })
    await user.clear(input)
    await user.type(input, 'other.test')
    expect(screen.getByText(/Skriv en full adresse/)).toBeInTheDocument()
    await new Promise(r => setTimeout(r, 800))
    expect(window.localStorage.getItem('digiung_lab.server')).toBeNull()
  })

  // Review B #8: a pause while typing applied «https://lab» and saved it, and
  // getting back meant typing the default URL exactly.
  it('does not apply a host without a dot, and resets to the default', async () => {
    window.localStorage.setItem('digiung_lab.server', 'http://gammel.test')
    let oldHostHit = false
    server.use(http.get('http://gammel.test/*', () => { oldHostHit = true; return HttpResponse.error() }))
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Innstillinger' }))
    await user.click(screen.getByRole('button', { name: /^Server-URL/ }))
    const input = screen.getByRole('textbox', { name: 'Server-URL' })
    expect(input).toHaveValue('http://gammel.test')
    expect(oldHostHit).toBe(true)

    await user.clear(input)
    await user.type(input, 'https://lab')
    expect(screen.getByText(/med et fullt vertsnavn/)).toBeInTheDocument()
    await new Promise(r => setTimeout(r, 800))
    expect(window.localStorage.getItem('digiung_lab.server')).toBe('http://gammel.test')

    await user.click(screen.getByRole('button', { name: 'Tilbakestill til standard' }))
    expect(input).toHaveValue(fx.API_BASE)
    await waitFor(() => expect(window.localStorage.getItem('digiung_lab.server')).toBeNull())
    expect(await screen.findByDisplayValue('Ungdata-rapporter')).toBeInTheDocument()
  })
})
